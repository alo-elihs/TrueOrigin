// TrueOrigin v0.8 contract tests, local chain only.
// Run: npm run compile && npm run test:contract
// Deploys ProductRegistry, ProductRegistryViews, and
// TrueOriginDirectory on a local ganache chain. No network, no
// wallet funds, no gas spent on a real chain. Every v0.8 audit fix
// is proved here with real transactions, including the reverts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { ethers } from "ethers";
import ganache from "ganache";
import "../core/identity.js";
import { buildMerkleTree, merkleLeaf } from "../scripts/merkle-batch.mjs";

const Identity = globalThis.TrueOriginIdentity;
const HONEY_GTIN = "09506000134352";
const OLIVE_GTIN = "09506000134369";
const EXPIRY = 1861920000; // 1 Jan 2029
const ZERO = ethers.ZeroAddress;

const registryArtifact = JSON.parse(
  readFileSync(new URL("../build/ProductRegistry.json", import.meta.url), "utf8")
);
const viewsArtifact = JSON.parse(
  readFileSync(new URL("../build/ProductRegistryViews.json", import.meta.url), "utf8")
);
const directoryArtifact = JSON.parse(
  readFileSync(new URL("../build/TrueOriginDirectory.json", import.meta.url), "utf8")
);

function concealedHash(serial, code) {
  return "0x" + createHash("sha256").update(serial + "|" + code).digest("hex");
}

async function expectRevert(promise, name) {
  try {
    const result = await promise;
    if (result && typeof result.wait === "function") {
      const receipt = await result.wait();
      if (receipt.status === 0) return;
    }
  } catch (e) {
    // No JSON.stringify here: ethers errors hold BigInts.
    const text = String(e.message || e) + " " + (e.errorName || "");
    assert.ok(
      text.includes(name),
      `expected revert ${name}, got: ${String(e.message || e).slice(0, 300)}`
    );
    return;
  }
  assert.fail(`expected revert ${name}, but the call succeeded`);
}

async function setup() {
  // Shanghai, matching the evmVersion pinned in scripts/compile.mjs.
  // The mnemonic is set explicitly so the funded accounts are the
  // standard deterministic ones, and the local wallets below match
  // them exactly.
  const phrase = "myth like bonus scare over problem client lizard pioneer submit female collect";
  const ganacheProvider = ganache.provider({
    chain: { chainId: 1337, hardfork: "shanghai" },
    wallet: { mnemonic: phrase, totalAccounts: 10 },
  });
  const provider = new ethers.BrowserProvider(ganacheProvider);
  // Local wallets, not JsonRpcSigners: a JsonRpcSigner signs with the
  // personal_sign RPC, which ganache does not implement, so birth
  // messages would fail to sign. These wallets are the funded
  // ganache accounts, 100 ETH each on the local chain. Each is
  // wrapped in a NonceManager: without it, a deploy sent right
  // after the previous one can read a stale nonce from ganache and
  // fail with a nonce mismatch.
  const localWallet = (index) =>
    new ethers.NonceManager(
      ethers.HDNodeWallet.fromPhrase(phrase, undefined, `m/44'/60'/0'/0/${index}`).connect(provider)
    );
  const owner = localWallet(0);
  const makerA = localWallet(1);
  const makerB = localWallet(2);
  const makerC = localWallet(3);
  const stranger = localWallet(4);

  const registryFactory = new ethers.ContractFactory(
    registryArtifact.abi,
    registryArtifact.bytecode,
    owner
  );
  const registry = await registryFactory.deploy();
  await registry.waitForDeployment();
  const registryAddress = await registry.getAddress();

  const viewsFactory = new ethers.ContractFactory(
    viewsArtifact.abi,
    viewsArtifact.bytecode,
    owner
  );
  const views = await viewsFactory.deploy(registryAddress);
  await views.waitForDeployment();

  const directoryFactory = new ethers.ContractFactory(
    directoryArtifact.abi,
    directoryArtifact.bytecode,
    owner
  );
  const directory = await directoryFactory.deploy();
  await directory.waitForDeployment();

  // NonceManager.address is null: the address only comes from the
  // async getAddress, so resolve every signer address once here.
  const addr = {
    owner: await owner.getAddress(),
    makerA: await makerA.getAddress(),
    makerB: await makerB.getAddress(),
    makerC: await makerC.getAddress(),
    stranger: await stranger.getAddress(),
  };
  return { provider, owner, makerA, makerB, makerC, stranger, registry, views, directory, registryAddress, addr };
}

async function signBirth(registry, wallet, gtin, serial, productHash, batch, expiry) {
  const messageHash = await registry.birthMessageHash(gtin, serial, productHash, batch, expiry);
  return wallet.signMessage(ethers.getBytes(messageHash));
}

async function registerMaker(registry, wallet, name) {
  const tx = await registry.connect(wallet).registerMaker(name);
  await tx.wait();
}

async function registerUnit(registry, wallet, gtin, serial, batch, productHash, expiry, concealed = ethers.ZeroHash) {
  const signature = await signBirth(registry, wallet, gtin, serial, productHash, batch, expiry);
  const tx = await registry
    .connect(wallet)
    .registerProductWithConcealed(gtin, serial, productHash, batch, expiry, signature, concealed);
  await tx.wait();
  return signature;
}

test("registry bytecode fits under the 24KB Spurious Dragon limit", () => {
  const bytes = registryArtifact.bytecode.length / 2 - 1;
  assert.ok(bytes <= 24576, `registry is ${bytes} bytes, over the 24576 limit`);
  assert.equal(registryArtifact.abi.some((e) => e.type === "error" && e.name === "InvalidSerial"), true);
});

test("fix 7: on chain checksum accepts a good wallet serial and rejects a bad checksum and a legacy serial", async () => {
  const { registry, makerA } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  const good = await Identity.generateWalletSerial("SUNR", "HONE");
  assert.equal(await registry.validateSerialChecksum(good), true);
  const bad = good.slice(0, 21) + (good[21] === "A" ? "B" : "A") + good.slice(22);
  assert.equal(await registry.validateSerialChecksum(bad), false);
  assert.equal(await registry.validateSerialChecksum("HON2026A001"), false);
  assert.equal(await registry.validateSerialChecksum("SUNRHONE"), false);

  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  await expectRevert(
    (async () => {
      const sig = await signBirth(registry, makerA, HONEY_GTIN, bad, productHash, "HON2026A", EXPIRY);
      return registry.connect(makerA).registerProduct.staticCall(HONEY_GTIN, bad, productHash, "HON2026A", EXPIRY, sig);
    })(),
    "InvalidSerial"
  );
  await expectRevert(
    (async () => {
      const sig = await signBirth(registry, makerA, HONEY_GTIN, "HON2026A001", productHash, "HON2026A", EXPIRY);
      return registry.connect(makerA).registerProduct.staticCall(HONEY_GTIN, "HON2026A001", productHash, "HON2026A", EXPIRY, sig);
    })(),
    "InvalidSerial"
  );
  const sig = await signBirth(registry, makerA, HONEY_GTIN, good, productHash, "HON2026A", EXPIRY);
  const tx = await registry.connect(makerA).registerProduct(HONEY_GTIN, good, productHash, "HON2026A", EXPIRY, sig);
  await tx.wait();
  assert.equal(await registry.productExists(await registry.productKey(HONEY_GTIN, good)), true);
});

test("fix 8: a malleated high-s signature is rejected", async () => {
  const { registry, makerA } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  const good = await signBirth(registry, makerA, HONEY_GTIN, serial, productHash, "HON2026A", EXPIRY);
  const parsed = ethers.Signature.from(good);
  const n = BigInt("0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141");
  // ethers refuses to build a high-s Signature, so serialise by hand:
  // r, then n minus s, then the flipped v.
  const malleated = ethers.concat([
    ethers.getBytes(parsed.r),
    ethers.getBytes(ethers.toBeHex(n - BigInt(parsed.s), 32)),
    new Uint8Array([parsed.v === 27 ? 28 : 27]),
  ]);
  assert.notEqual(malleated, good);
  await expectRevert(
    registry.connect(makerA).registerProduct.staticCall(HONEY_GTIN, serial, productHash, "HON2026A", EXPIRY, malleated),
    "InvalidSignature"
  );
  // The good signature still works.
  const tx = await registry.connect(makerA).registerProduct(HONEY_GTIN, serial, productHash, "HON2026A", EXPIRY, good);
  await tx.wait();
});

test("fix 1: a concealed check needs proof of the code, and a wrong code changes nothing", async () => {
  const { registry, views, makerA } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  const code = "A1B2C3D4";
  const hash = concealedHash(serial, code);
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  await registerUnit(registry, makerA, HONEY_GTIN, serial, "HON2026A", productHash, EXPIRY, hash);
  assert.equal(await views.hasConcealedCodeHash(HONEY_GTIN, serial), true);

  // Plain recordScan with a concealed check must refuse: proof required.
  await expectRevert(
    registry.recordScan.staticCall(HONEY_GTIN, serial, "Paris", true),
    "ConcealedProofRequired"
  );
  // A wrong code reverts and the scan count does not move.
  await expectRevert(
    registry.recordScanWithConcealed.staticCall(HONEY_GTIN, serial, "Paris", "ZZZZZZZZ"),
    "ProofMismatch"
  );
  let used = await views.isSerialUsed(HONEY_GTIN, serial);
  assert.equal(used[1], 0n, "a wrong code must not record a scan");

  // The right code records the first use.
  const tx = await registry.recordScanWithConcealed(HONEY_GTIN, serial, "Lagos", code);
  await tx.wait();
  used = await views.isSerialUsed(HONEY_GTIN, serial);
  assert.equal(used[1], 1n);
  assert.equal(used[2], true);
  // A second use of the same code is recorded as already used.
  const tx2 = await registry.recordScanWithConcealed(HONEY_GTIN, serial, "Abuja", code);
  await tx2.wait();
  used = await views.isSerialUsed(HONEY_GTIN, serial);
  assert.equal(used[1], 2n);
  assert.equal(used[2], true);

  // v0.9.2 self-audit fix: the legacy path is gone. A product with
  // no stored hash cannot be burned through recordScan at all.
  const legacySerial = await Identity.generateWalletSerial("SUNR", "HONE");
  await registerUnit(registry, makerA, HONEY_GTIN, legacySerial, "HON2026A", productHash, EXPIRY);
  assert.equal(await views.hasConcealedCodeHash(HONEY_GTIN, legacySerial), false);
  await expectRevert(
    registry.recordScan.staticCall(HONEY_GTIN, legacySerial, "Paris", true),
    "ConcealedProofRequired"
  );
  await expectRevert(
    registry.recordScanWithConcealed.staticCall(HONEY_GTIN, legacySerial, "Paris", "A1B2C3D4"),
    "NoConcealedHash"
  );
  const legacyUsed = await views.isSerialUsed(HONEY_GTIN, legacySerial);
  assert.equal(legacyUsed[1], 0n, "a refused concealed check must not record a scan");
  assert.equal(legacyUsed[2], false, "the flag must not be burned without proof");
  // Migration path: the maker stores the hash afterwards, before
  // first use, and the concealed check then works with proof.
  const legacyCode = "A1B2C3D4";
  const setTx = await registry.connect(makerA).setConcealedCodeHash(HONEY_GTIN, legacySerial, concealedHash(legacySerial, legacyCode));
  await setTx.wait();
  assert.equal(await views.hasConcealedCodeHash(HONEY_GTIN, legacySerial), true);
  const tx3 = await registry.recordScanWithConcealed(HONEY_GTIN, legacySerial, "Paris", legacyCode);
  await tx3.wait();
  const legacyUsedAfter = await views.isSerialUsed(HONEY_GTIN, legacySerial);
  assert.equal(legacyUsedAfter[1], 1n);
  assert.equal(legacyUsedAfter[2], true);
});

test("fix 1: setConcealedCodeHash stores a hash after registration, only before first use", async () => {
  const { registry, views, makerA, makerB } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  await registerMaker(registry, makerB, "Atlas Grove");
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  await registerUnit(registry, makerA, HONEY_GTIN, serial, "HON2026A", productHash, EXPIRY);
  // Another maker cannot set it.
  await expectRevert(
    registry.connect(makerB).setConcealedCodeHash.staticCall(HONEY_GTIN, serial, concealedHash(serial, "A1B2C3D4")),
    "NotMakerOrOwner"
  );
  const tx = await registry.connect(makerA).setConcealedCodeHash(HONEY_GTIN, serial, concealedHash(serial, "A1B2C3D4"));
  await tx.wait();
  assert.equal(await views.hasConcealedCodeHash(HONEY_GTIN, serial), true);
  // After the code is used, the hash cannot be changed.
  const use = await registry.recordScanWithConcealed(HONEY_GTIN, serial, "Lagos", "A1B2C3D4");
  await use.wait();
  await expectRevert(
    registry.connect(makerA).setConcealedCodeHash.staticCall(HONEY_GTIN, serial, concealedHash(serial, "ZZZZZZZZ")),
    "InvalidState"
  );
});

test("v0.9.2: registerBatchWithConcealed stores a hash per unit, and the code proves on chain", async () => {
  // The two registration flows the producer page and the relayer
  // use. Before this fix both registered without a hash on chain,
  // so no concealed check could ever be proved.
  const { registry, views, makerA } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  const serials = await Identity.generateWalletSerials("SUNR", "HONE", 3);
  const codes = ["A1B2C3D4", "E5F6G7H8", "I9J0K1L2"];
  const hashes = serials.map((s, i) => concealedHash(s, codes[i]));
  const sigs = [];
  for (const s of serials) sigs.push(await signBirth(registry, makerA, HONEY_GTIN, s, productHash, "HON2026A", EXPIRY));
  const tx = await registry.connect(makerA).registerBatchWithConcealed(
    serials.map(() => HONEY_GTIN), serials,
    serials.map(() => productHash), serials.map(() => "HON2026A"),
    serials.map(() => EXPIRY), sigs, hashes
  );
  await tx.wait();
  for (let i = 0; i < serials.length; i++) {
    assert.equal(await views.hasConcealedCodeHash(HONEY_GTIN, serials[i]), true);
  }
  await expectRevert(
    registry.recordScanWithConcealed.staticCall(HONEY_GTIN, serials[0], "Paris", "ZZZZZZZZ"),
    "ProofMismatch"
  );
  const use = await registry.recordScanWithConcealed(HONEY_GTIN, serials[0], "Lagos", codes[0]);
  await use.wait();
  const used = await views.isSerialUsed(HONEY_GTIN, serials[0]);
  assert.equal(used[1], 1n);
  assert.equal(used[2], true);
  // A plain recordScan still works, and still cannot burn the flag.
  const plain = await registry.recordScan(HONEY_GTIN, serials[1], "Paris", false);
  await plain.wait();
  assert.equal((await views.isSerialUsed(HONEY_GTIN, serials[1]))[2], false);
  await expectRevert(
    registry.recordScan.staticCall(HONEY_GTIN, serials[1], "Paris", true),
    "ConcealedProofRequired"
  );
});

test("fix 2: verifyMaker needs Pending plus evidence, and addMaker is bootstrap only", async () => {
  const { registry, views, owner, makerA, addr } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  // Unverified, no evidence: verifyMaker must refuse.
  await expectRevert(registry.connect(owner).verifyMaker.staticCall(addr.makerA), "InvalidState");
  const evidence = ethers.keccak256(ethers.toUtf8Bytes("evidence pack"));
  const tx = await registry
    .connect(makerA)
    .requestVerification(evidence, "Sunrise Bee Farm Ltd", "RC123456", "9506000", "sunrisebee.example", "hello@sunrisebee.example");
  await tx.wait();
  assert.equal(Number(await views.makerVerificationLevel(addr.makerA)), 1);
  const verify = await registry.connect(owner).verifyMaker(addr.makerA);
  await verify.wait();
  assert.equal(Number(await views.makerVerificationLevel(addr.makerA)), 2);
  const lab = ethers.keccak256(ethers.toUtf8Bytes("lab attestation"));
  const certify = await registry.connect(owner).certifyMaker(addr.makerA, lab);
  await certify.wait();
  assert.equal(Number(await views.makerVerificationLevel(addr.makerA)), 3);

  // Bootstrap: addMaker works while it is on, then never again.
  assert.equal(await registry.bootstrapMode(), true);
  const freshMaker = ethers.Wallet.createRandom().address;
  const added = await registry.connect(owner).addMaker(freshMaker);
  await added.wait();
  const off = await registry.connect(owner).disableBootstrap();
  await off.wait();
  assert.equal(await registry.bootstrapMode(), false);
  await expectRevert(registry.connect(owner).disableBootstrap.staticCall(), "InvalidState");
  const other = ethers.Wallet.createRandom().address;
  await expectRevert(registry.connect(owner).addMaker.staticCall(other), "InvalidState");
});

test("fix 3: a prefix claim is a request until the owner approves it", async () => {
  const { registry, views, owner, makerA, makerB, addr } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  await registerMaker(registry, makerB, "Copy Farm");
  const domainProof = ethers.keccak256(ethers.toUtf8Bytes("sunrisebee.example"));
  const gs1Proof = ethers.keccak256(ethers.toUtf8Bytes("9506000"));
  const filed = await registry.connect(makerA).claimCompanyPrefix("SUNR", "9506000", domainProof, gs1Proof);
  await filed.wait();
  // A request grants nothing.
  assert.equal(await views.getPrefixOwner("SUNR"), ZERO);
  const req = await views.getPrefixClaimRequest("SUNR");
  assert.equal(req[0], addr.makerA);
  assert.equal(req[5], true);
  // A second request for the same prefix is refused while one is pending.
  await expectRevert(
    registry.connect(makerB).claimCompanyPrefix.staticCall("SUNR", "9506001", domainProof, gs1Proof),
    "InvalidState"
  );
  // Approving with no request reverts.
  await expectRevert(registry.connect(owner).approvePrefixClaim.staticCall("ATLS"), "NotFound");
  // Only the owner can approve.
  await expectRevert(registry.connect(makerB).approvePrefixClaim.staticCall("SUNR"), "NotOwner");
  const approved = await registry.connect(owner).approvePrefixClaim("SUNR");
  await approved.wait();
  assert.equal(await views.getPrefixOwner("SUNR"), addr.makerA);
  const cleared = await views.getPrefixClaimRequest("SUNR");
  assert.equal(cleared[5], false, "the request is deleted on approval");
  // The owner now rejects a fresh request path: makerB claims another prefix, owner rejects it.
  const filedB = await registry.connect(makerB).claimCompanyPrefix("ATLS", "9506001", domainProof, gs1Proof);
  await filedB.wait();
  const rejected = await registry.connect(owner).rejectPrefixClaim("ATLS");
  await rejected.wait();
  assert.equal(await views.getPrefixOwner("ATLS"), ZERO);
  // After a rejection the prefix can be claimed again.
  const filedAgain = await registry.connect(makerB).claimCompanyPrefix("ATLS", "9506001", domainProof, gs1Proof);
  await filedAgain.wait();
});

test("fix 4: a dispute can be filed twice for the same prefix", async () => {
  const { registry, views, owner, makerA, makerB, makerC, addr } = await setup();
  await registerMaker(registry, makerA, "Fake Sunrise");
  await registerMaker(registry, makerB, "Sunrise Bee Farm");
  await registerMaker(registry, makerC, "Third Farm");
  const proof = ethers.keccak256(ethers.toUtf8Bytes("proof"));
  await (await registry.connect(makerA).claimCompanyPrefix("SUNR", "9506000", proof, proof)).wait();
  await (await registry.connect(owner).approvePrefixClaim("SUNR")).wait();
  const dispute = ethers.keccak256(ethers.toUtf8Bytes("trademark"));
  await (await registry.connect(makerB).claimPrefix("SUNR", dispute)).wait();
  // v0.9.2 self-audit fix: an open dispute cannot be overwritten.
  // A second filing while one is open reverts, so the first
  // claimant cannot lose their dispute silently.
  await expectRevert(
    registry.connect(makerC).claimPrefix.staticCall("SUNR", dispute),
    "InvalidState"
  );
  await (await registry.connect(owner).disputePrefix("SUNR", true)).wait();
  assert.equal(await views.getPrefixOwner("SUNR"), addr.makerB);
  // The claim is cleared: a third maker can file a new dispute.
  await (await registry.connect(makerC).claimPrefix("SUNR", dispute)).wait();
  await (await registry.connect(owner).disputePrefix("SUNR", false)).wait();
  assert.equal(await views.getPrefixOwner("SUNR"), addr.makerB, "a rejected dispute keeps the prefix");
  // And a third dispute can still be filed after that.
  await (await registry.connect(makerC).claimPrefix("SUNR", dispute)).wait();
});

test("fix 5: deactivateBatch touches only the named maker products", async () => {
  const { registry, views, owner, makerA, makerB, addr } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  await registerMaker(registry, makerB, "Atlas Grove");
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  const serialA = await Identity.generateWalletSerial("SUNR", "HONE");
  const serialB = await Identity.generateWalletSerial("ATLS", "OLIV");
  await registerUnit(registry, makerA, HONEY_GTIN, serialA, "SHARED", productHash, EXPIRY);
  await registerUnit(registry, makerB, OLIVE_GTIN, serialB, "SHARED", productHash, EXPIRY);
  // Both makers share the batch code SHARED. Recall only makerA.
  const tx = await registry.connect(owner).deactivateBatch(addr.makerA, "SHARED", "Recall");
  await tx.wait();
  const productA = await views.getProduct(HONEY_GTIN, serialA);
  const productB = await views.getProduct(OLIVE_GTIN, serialB);
  assert.equal(productA.deactivated, true);
  assert.equal(productB.deactivated, false, "the other maker product in the same batch must stay active");
  const keysA = await views.getBatchKeys(addr.makerA, "SHARED");
  const keysB = await views.getBatchKeys(addr.makerB, "SHARED");
  assert.equal(keysA.length, 1);
  assert.equal(keysB.length, 1);
  assert.notEqual(keysA[0], keysB[0]);
});

test("fix 6: deactivating a maker with many products is one flag, and scans show Red", async () => {
  const { registry, views, owner, makerA, addr } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  const serials = await Identity.generateWalletSerials("SUNR", "HONE", 25);
  // 20 in one batch, 5 in a second batch.
  const batch = async (list) => {
    const gtins = list.map(() => HONEY_GTIN);
    const hashes = list.map(() => productHash);
    const batches = list.map(() => "HON2026A");
    const expiries = list.map(() => EXPIRY);
    const sigs = [];
    for (const s of list) sigs.push(await signBirth(registry, makerA, HONEY_GTIN, s, productHash, "HON2026A", EXPIRY));
    const tx = await registry.connect(makerA).registerBatch(gtins, list, hashes, batches, expiries, sigs);
    await tx.wait();
  };
  await batch(serials.slice(0, 20));
  await batch(serials.slice(20));
  const tx = await registry.connect(owner).deactivateMaker(addr.makerA, "Fraud finding");
  await tx.wait();
  for (const serial of serials) {
    const product = await views.getProduct(HONEY_GTIN, serial);
    assert.equal(product.deactivated, true, `${serial} must show deactivated`);
    const verdict = await views.verifyProduct(HONEY_GTIN, serial, productHash);
    assert.equal(verdict[4], true, "verifyProduct must report deactivated");
  }
  assert.equal(await views.makerVerificationLevel(addr.makerA), 0n);
  // A deactivated maker cannot register again.
  const fresh = await Identity.generateWalletSerial("SUNR", "HONE");
  await expectRevert(
    (async () => {
      const sig = await signBirth(registry, makerA, HONEY_GTIN, fresh, productHash, "HON2026A", EXPIRY);
      return registry.connect(makerA).registerProduct.staticCall(HONEY_GTIN, fresh, productHash, "HON2026A", EXPIRY, sig);
    })(),
    "NotMaker"
  );
});

test("v0.8-verify: a deactivated maker can be reinstated to Pending, then verified again", async () => {
  const { registry, views, owner, makerA, addr } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  const evidence = ethers.keccak256(ethers.toUtf8Bytes("evidence pack"));
  const req = await registry
    .connect(makerA)
    .requestVerification(evidence, "Sunrise Bee Farm Ltd", "RC123456", "9506000", "sunrisebee.example", "hello@sunrisebee.example");
  await req.wait();
  const verified = await registry.connect(owner).verifyMaker(addr.makerA);
  await verified.wait();
  assert.equal(Number(await views.makerVerificationLevel(addr.makerA)), 2);
  // Deactivate for a fraud finding, then reinstate after an appeal.
  const deactivated = await registry.connect(owner).deactivateMaker(addr.makerA, "Fraud finding");
  await deactivated.wait();
  assert.equal(Number(await views.makerVerificationLevel(addr.makerA)), 0);
  // verifyMaker must refuse while deactivated, even with evidence on file.
  await expectRevert(registry.connect(owner).verifyMaker.staticCall(addr.makerA), "MakerIsDeactivated");
  // A maker that was never deactivated cannot be reinstated.
  const stranger = ethers.Wallet.createRandom().address;
  await expectRevert(registry.connect(owner).reactivateMaker.staticCall(stranger, "Appeal"), "InvalidState");
  const reactivated = await registry.connect(owner).reactivateMaker(addr.makerA, "Appeal upheld, evidence rechecked");
  await reactivated.wait();
  // Back to Pending, level 1, evidence hash kept, so verifyMaker works again.
  assert.equal(Number(await views.makerVerificationLevel(addr.makerA)), 1);
  const verifiedAgain = await registry.connect(owner).verifyMaker(addr.makerA);
  await verifiedAgain.wait();
  assert.equal(Number(await views.makerVerificationLevel(addr.makerA)), 2);
});

test("fix 9: pause blocks registrations, owner transfer is two step", async () => {
  const { registry, views, owner, makerA, stranger, addr } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  const paused = await registry.connect(owner).pauseRegistrations();
  await paused.wait();
  assert.equal(await registry.registrationsPaused(), true);
  await expectRevert(
    (async () => {
      const sig = await signBirth(registry, makerA, HONEY_GTIN, serial, productHash, "HON2026A", EXPIRY);
      return registry.connect(makerA).registerProduct.staticCall(HONEY_GTIN, serial, productHash, "HON2026A", EXPIRY, sig);
    })(),
    "Paused"
  );
  await expectRevert(
    registry.connect(makerA).registerMerkleRoot.staticCall(ethers.keccak256(ethers.toUtf8Bytes("root")), "HON2026A", 10, EXPIRY),
    "Paused"
  );
  // Scans still work while paused.
  await expectRevert(registry.recordScan.staticCall(HONEY_GTIN, serial, "Paris", false), "NotFound");
  const unpaused = await registry.connect(owner).unpauseRegistrations();
  await unpaused.wait();
  const sig = await signBirth(registry, makerA, HONEY_GTIN, serial, productHash, "HON2026A", EXPIRY);
  const tx = await registry.connect(makerA).registerProduct(HONEY_GTIN, serial, productHash, "HON2026A", EXPIRY, sig);
  await tx.wait();

  // Two step owner transfer.
  await expectRevert(registry.connect(stranger).transferOwnership.staticCall(addr.stranger), "NotOwner");
  const proposed = await registry.connect(owner).transferOwnership(addr.stranger);
  await proposed.wait();
  assert.equal(await registry.pendingOwner(), addr.stranger);
  await expectRevert(registry.connect(owner).acceptOwnership.staticCall(), "NotPendingOwner");
  const accepted = await registry.connect(stranger).acceptOwnership();
  await accepted.wait();
  assert.equal(await registry.owner(), addr.stranger);
  assert.equal(await registry.pendingOwner(), ZERO);
  await expectRevert(registry.connect(owner).pauseRegistrations.staticCall(), "NotOwner");
  const pausedAgain = await registry.connect(stranger).pauseRegistrations();
  await pausedAgain.wait();
  assert.equal(await registry.registrationsPaused(), true);
});

test("fix 9: previous registry can be set once, and the directory records versions", async () => {
  const { registry, directory, owner, registryAddress } = await setup();
  const oldAddress = ethers.Wallet.createRandom().address;
  const set = await registry.connect(owner).setPreviousRegistry(oldAddress);
  await set.wait();
  assert.equal(await registry.previousRegistry(), oldAddress);
  await expectRevert(registry.connect(owner).setPreviousRegistry.staticCall(oldAddress), "InvalidState");
  const recorded = await directory.connect(owner).setRegistry(8, registryAddress, "0.8.0");
  await recorded.wait();
  assert.equal(await directory.registryForVersion(8), registryAddress);
  assert.equal(await directory.latestRegistry(), registryAddress);
  assert.equal(await directory.versionLabel(8), "0.8.0");
  await expectRevert(directory.connect(owner).setRegistry.staticCall(8, registryAddress, "0.8.0"), "AlreadyExists");
  const recordedOld = await directory.connect(owner).setRegistry(4, oldAddress, "0.4.0");
  await recordedOld.wait();
  assert.equal(await directory.latestVersion(), 8n);
  assert.equal(await directory.registryForVersion(4), oldAddress);
});

test("fix 10: one merkle root covers many serials, units claim on demand", async () => {
  const { registry, views, makerA, makerB, addr } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  await registerMaker(registry, makerB, "Atlas Grove");
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  const serials = await Identity.generateWalletSerials("SUNR", "HONE", 50);
  const leaves = serials.map((s) => merkleLeaf(HONEY_GTIN, s, productHash, "HON2026A", EXPIRY));
  const { root, proofs } = buildMerkleTree(leaves);
  assert.equal(await registry.verifyMerkleProof(root, leaves[0], proofs[0]), true);
  assert.equal(await registry.verifyMerkleProof(root, leaves[0], proofs[1]), false);
  const registered = await registry.connect(makerA).registerMerkleRoot(root, "HON2026A", 50, EXPIRY);
  await registered.wait();
  const stored = await registry.merkleBatches(root);
  assert.equal(stored[0], addr.makerA);
  assert.equal(stored[1], 50n);
  // Another maker cannot claim from this root.
  await expectRevert(
    (async () => {
      const sig = await signBirth(registry, makerB, HONEY_GTIN, serials[0], productHash, "HON2026A", EXPIRY);
      return registry.connect(makerB).claimMerkleUnit.staticCall(HONEY_GTIN, serials[0], productHash, "HON2026A", EXPIRY, sig, proofs[0]);
    })(),
    "NotFound"
  );
  // A bad proof reverts.
  await expectRevert(
    (async () => {
      const sig = await signBirth(registry, makerA, HONEY_GTIN, serials[0], productHash, "HON2026A", EXPIRY);
      return registry.connect(makerA).claimMerkleUnit.staticCall(HONEY_GTIN, serials[0], productHash, "HON2026A", EXPIRY, sig, proofs[1]);
    })(),
    "ProofMismatch"
  );
  // Claim three units, including the last one of an odd sized batch.
  for (const i of [0, 24, 49]) {
    const sig = await signBirth(registry, makerA, HONEY_GTIN, serials[i], productHash, "HON2026A", EXPIRY);
    const tx = await registry.connect(makerA).claimMerkleUnit(HONEY_GTIN, serials[i], productHash, "HON2026A", EXPIRY, sig, proofs[i]);
    await tx.wait();
    assert.equal(await registry.productExists(await registry.productKey(HONEY_GTIN, serials[i])), true);
  }
  // A claimed unit cannot be claimed twice.
  await expectRevert(
    (async () => {
      const sig = await signBirth(registry, makerA, HONEY_GTIN, serials[0], productHash, "HON2026A", EXPIRY);
      return registry.connect(makerA).claimMerkleUnit.staticCall(HONEY_GTIN, serials[0], productHash, "HON2026A", EXPIRY, sig, proofs[0]);
    })(),
    "AlreadyExists"
  );
  // The plain batch path still works alongside merkle batches.
  const plainSerial = await Identity.generateWalletSerial("SUNR", "HONE");
  const plainSig = await signBirth(registry, makerA, HONEY_GTIN, plainSerial, productHash, "HON2026B", EXPIRY);
  const plain = await registry.connect(makerA).registerProduct(HONEY_GTIN, plainSerial, productHash, "HON2026B", EXPIRY, plainSig);
  await plain.wait();
  const keys = await views.getBatchKeys(addr.makerA, "HON2026A");
  assert.equal(keys.length, 3, "only claimed merkle units are in the batch list");
});

test("regression: registerBatch up to 20 works, 21 reverts, and views read everything", async () => {
  const { registry, views, makerA, addr } = await setup();
  await registerMaker(registry, makerA, "Sunrise Bee Farm");
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  const serials = await Identity.generateWalletSerials("SUNR", "HONE", 21);
  const makeBatch = async (list, useStaticCall = false) => {
    const sigs = [];
    for (const s of list) sigs.push(await signBirth(registry, makerA, HONEY_GTIN, s, productHash, "HON2026A", EXPIRY));
    const call = registry.connect(makerA).registerBatch;
    const args = [
      list.map(() => HONEY_GTIN),
      list,
      list.map(() => productHash),
      list.map(() => "HON2026A"),
      list.map(() => EXPIRY),
      sigs,
    ];
    return useStaticCall ? call.staticCall(...args) : call(...args);
  };
  await expectRevert(makeBatch(serials, true), "BatchError");
  const tx = await makeBatch(serials.slice(0, 20));
  await tx.wait();
  const makers = await views.getMakers();
  assert.equal(makers.length, 1);
  assert.equal(makers[0], addr.makerA);
  const info = await views.makerInfo(addr.makerA);
  assert.equal(info[0], true);
  assert.equal(info[2], true);
  assert.equal(info[3], "Sunrise Bee Farm");
  const keys = await views.getMakerProducts(addr.makerA);
  assert.equal(keys.length, 20);
  const product = await views.getProduct(HONEY_GTIN, serials[0]);
  assert.equal(product.maker, addr.makerA);
  assert.equal(product.batch, "HON2026A");
  const verdict = await views.verifyProduct(HONEY_GTIN, serials[0], productHash);
  assert.equal(verdict[0], true);
  assert.equal(verdict[1], true);
  assert.equal(verdict[3], true);
  assert.equal(verdict[4], false);
  const eventTx = await registry
    .connect(makerA)
    .addEvent(HONEY_GTIN, serials[0], "ObjectEvent", "Harvest", "Ilorin", "18 Nov 2026", "Beekeeper record");
  await eventTx.wait();
  const events = await views.getEvents(HONEY_GTIN, serials[0]);
  assert.equal(events.length, 1);
  assert.equal(events[0].what, "Harvest");
  const scan = await registry.recordScan(HONEY_GTIN, serials[0], "Paris", false);
  await scan.wait();
  const used = await views.isSerialUsed(HONEY_GTIN, serials[0]);
  assert.equal(used[1], 1n);
  assert.equal(Number(await views.productVerificationLevel(HONEY_GTIN, serials[0])), 0);
});
