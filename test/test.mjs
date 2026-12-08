// TrueOrigin v0.3 local tests. No network, no wallet funds, no deploy.
// Run: npm run compile && npm test
// Checks the GTIN rule, the serial key, the canonical birth record
// hash, and the sign and recover round trip that the contract uses,
// plus that the compiled contract holds every function and event.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ethers } from "ethers";
import "../core/identity.js";
import { canonicalBirthJson } from "../scripts/canonical.mjs";
import { buildMerkleTree, merkleLeaf, verifyMerkleProof } from "../scripts/merkle-batch.mjs";

const Identity = globalThis.TrueOriginIdentity;

// keccak256 over standard ABI encoding (Solidity abi.encode), not the
// packed encoding. Same helper as scripts/merkle-batch.mjs, kept local
// so this file stays independent. See the note there.
function keccakAbi(types, values) {
  return ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(types, values));
}

// Mirror of ProductRegistry.validateGtin and core/identity.js.
function validateGtin(gtin) {
  if (typeof gtin !== "string" || gtin.length !== 14) return false;
  let total = 0;
  for (let j = 0; j < 13; j++) {
    const d = gtin.charCodeAt(j) - 48;
    if (d < 0 || d > 9) return false;
    total += j % 2 === 0 ? d * 3 : d;
  }
  const check = gtin.charCodeAt(13) - 48;
  if (check < 0 || check > 9) return false;
  return (10 - (total % 10)) % 10 === check;
}

const HONEY_GTIN = "09506000134352";
const OLIVE_GTIN = "09506000134369";

test("GTIN check digit accepts both demo GTINs", () => {
  assert.equal(validateGtin(HONEY_GTIN), true);
  assert.equal(validateGtin(OLIVE_GTIN), true);
});

test("GTIN check digit rejects a wrong digit, a short code, and a letter", () => {
  assert.equal(validateGtin("09506000134353"), false);
  assert.equal(validateGtin("0950600013435"), false);
  assert.equal(validateGtin("0950600013435A"), false);
  assert.equal(validateGtin(""), false);
});

test("product key is unique per GTIN plus serial", () => {
  const key = (gtin, serial) =>
    keccakAbi(["string", "string"], [gtin, serial]);
  const honey001 = key(HONEY_GTIN, "HON2026A001");
  assert.equal(honey001, key(HONEY_GTIN, "HON2026A001"));
  assert.notEqual(honey001, key(HONEY_GTIN, "HON2026A002"));
  assert.notEqual(honey001, key(OLIVE_GTIN, "HON2026A001"));
  assert.equal(honey001.length, 66);
});

test("canonical birth record hash is stable and 32 bytes", () => {
  const examples = JSON.parse(
    readFileSync(new URL("../data/examples.json", import.meta.url), "utf8")
  );
  const honey = examples.products[0];
  const json = canonicalBirthJson(honey, "HON2026A001");
  const hash = ethers.keccak256(ethers.toUtf8Bytes(json));
  assert.equal(hash, ethers.keccak256(ethers.toUtf8Bytes(json)));
  assert.equal(hash.length, 66);
  const parsed = JSON.parse(json);
  assert.equal(parsed.gtin, HONEY_GTIN);
  assert.equal(parsed.serial, "HON2026A001");
  assert.equal(parsed.batch, "HON2026A");
});

test("birth message signature recovers to the maker wallet", async () => {
  const wallet = ethers.Wallet.createRandom();
  const contractAddress = "0x0000000000000000000000000000000000000001";
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("demo birth record"));
  const expiry = 1861920000; // 20 Nov 2028
  const messageHash = keccakAbi(
    ["string", "string", "bytes32", "string", "uint64", "address", "uint256"],
    [HONEY_GTIN, "HON2026A001", productHash, "HON2026A", expiry, contractAddress, 80002]
  );
  const signature = await wallet.signMessage(ethers.getBytes(messageHash));
  const recovered = ethers.verifyMessage(ethers.getBytes(messageHash), signature);
  assert.equal(recovered, wallet.address);
});

test("birth message hash binds the chain and the contract, so it cannot replay", () => {
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("demo birth record"));
  const hashFor = (chainId, contractAddress) =>
    keccakAbi(
      ["string", "string", "bytes32", "string", "uint64", "address", "uint256"],
      [HONEY_GTIN, "HON2026A001", productHash, "HON2026A", 1861920000, contractAddress, chainId]
    );
  const base = hashFor(80002, "0x0000000000000000000000000000000000000001");
  assert.notEqual(base, hashFor(137, "0x0000000000000000000000000000000000000001"));
  assert.notEqual(base, hashFor(80002, "0x0000000000000000000000000000000000000002"));
});

test("wallet serial has the 4 plus 4 plus 12 plus 4 shape and a valid checksum", async () => {
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  assert.equal(serial.length, 24);
  assert.equal(serial.slice(0, 4), "SUNR");
  assert.equal(serial.slice(4, 8), "HONE");
  const parsed = await Identity.verifySerialChecksum(serial);
  assert.equal(parsed.format, "wallet");
  assert.equal(parsed.company, "SUNR");
  assert.equal(parsed.product, "HONE");
  assert.equal(parsed.random, serial.slice(8, 20));
  assert.equal(parsed.checksum, serial.slice(20, 24));
  assert.equal(parsed.checksumValid, true);
});

test("wallet serial checksum is deterministic for the same input", async () => {
  const first = await Identity.computeChecksum("SUNR", "HONE", "PWGANM55ZYYU");
  const second = await Identity.computeChecksum("SUNR", "HONE", "PWGANM55ZYYU");
  assert.equal(first, second);
  assert.equal(first, "QKUY");
});

test("worked examples from the docs verify", async () => {
  const honey = await Identity.verifySerialChecksum("SUNRHONELNE9GHGZMTAGR3N2");
  assert.equal(honey.checksumValid, true);
  assert.equal(honey.company, "SUNR");
  assert.equal(honey.product, "HONE");
  const olive = await Identity.verifySerialChecksum("ATLSOLIVBX21TQ998ZA5BYQA");
  assert.equal(olive.checksumValid, true);
  assert.equal(olive.company, "ATLS");
  assert.equal(olive.product, "OLIV");
});

test("10000 wallet serials are all unique and all checksums pass", async () => {
  const serials = await Identity.generateWalletSerials("SUNR", "HONE", 10000);
  assert.equal(serials.length, 10000);
  assert.equal(new Set(serials).size, 10000);
  const checks = await Promise.all(
    serials.map((s) => Identity.verifySerialChecksum(s))
  );
  const bad = checks.filter((c) => !c.checksumValid);
  assert.equal(bad.length, 0);
});

test("a serial with one character changed fails the checksum", async () => {
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  const flip = (text, index) => {
    const set = Identity.serialChars;
    const oldChar = text[index];
    const replacement = set[(set.indexOf(oldChar) + 1) % set.length];
    return text.slice(0, index) + replacement + text.slice(index + 1);
  };
  // Changing a checksum character always fails, because the stored
  // checksum no longer equals the computed one.
  const badChecksum = flip(serial, 21);
  assert.equal((await Identity.verifySerialChecksum(badChecksum)).checksumValid, false);
  // Changing a random part character fails unless the new serial
  // happens to land on the same 4 character checksum, odds about
  // 1 in 1,679,616 per change. Every position is checked here.
  for (let i = 8; i < 20; i++) {
    const changed = flip(serial, i);
    assert.equal(
      (await Identity.verifySerialChecksum(changed)).checksumValid,
      false,
      `single change at position ${i} should fail the checksum`
    );
  }
});

test("a legacy serial parses as legacy with no checksum", async () => {
  const parsed = await Identity.parseSerial("HON2026A001");
  assert.equal(parsed.format, "legacy");
  assert.equal(parsed.hasChecksum, false);
  assert.equal(parsed.checksumValid, false);
  assert.equal(parsed.company, null);
});

test("a bad prefix is rejected by the wallet generator", async () => {
  await assert.rejects(Identity.generateWalletSerial("SUN", "HONE"));
  await assert.rejects(Identity.generateWalletSerial("SUNR1", "HONE"));
  await assert.rejects(Identity.generateWalletSerial("SUNR", "HO"));
});

test("pack types cover every common product form, with distinct placements", () => {
  const types = Identity.packTypes;
  assert.deepEqual(Object.keys(types).sort(), ["aerosol", "blister_pack", "bottle_cap", "box", "can", "carton_drink", "drum_bulk", "foil_wrapped", "jar_tub", "label_scratch", "loose_bulk", "refill", "sachet", "sealed_bag", "tube", "vial_ampoule"]);
  assert.equal(types.box.placement, "Inside the pack, under a seal");
  assert.equal(types.bottle_cap.placement, "Under the cap");
  assert.equal(types.label_scratch.placement, "On the label, under a scratch layer");
  assert.equal(types.sachet.placement, "Inside the sachet, under the seal");
  assert.equal(types.can.placement, "Inside the lid, under the pull tab");
  assert.equal(types.jar_tub.placement, "Inside the lid");
  assert.equal(types.blister_pack.placement, "On the inner foil backing, under a blister");
  assert.equal(types.carton_drink.placement, "Inside the top seal, under the cap");
  assert.equal(types.drum_bulk.placement, "Inside the lid seal, on a sealed tag at the bung");
  assert.equal(types.loose_bulk.placement, "On the sales receipt or weigh label given at purchase");
  assert.equal(types.refill.placement, "Inside the refill pouch, under the seal, or on the sales receipt when you refill your own container");
  assert.equal(types.foil_wrapped.placement, "Inside the wrapper, under the foil");
  assert.equal(types.aerosol.placement, "Under the cap");
  for (const [id, t] of Object.entries(types)) {
    assert.equal(t.id, id);
    assert.ok(t.label && t.label.length > 0, id + " needs a label");
    assert.ok(t.placement && t.placement.length > 0, id + " needs a placement");
    assert.ok(t.publicQr && t.publicQr.length > 0, id + " needs a public QR placement");
    assert.ok(t.concealedLocation && t.concealedLocation.length > 0, id + " needs a concealed location");
    assert.ok(t.factoryInstruction && t.factoryInstruction.length > 20, id + " needs a factory instruction");
    assert.ok(t.shopperInstruction && t.shopperInstruction.length > 10, id + " needs a shopper instruction");
    assert.equal(typeof t.concealedInPack, "boolean", id + " needs concealedInPack");
    assert.equal(Identity.packTypeInfo(id).id, id);
    assert.equal(Identity.isValidPackType(id), true);
  }
  assert.equal(Identity.packTypeInfo("bottle_cap").label, "Bottle cap");
  assert.equal(Identity.packTypeInfo("unknown-pack"), null);
  assert.equal(Identity.packTypeInfo("").id, "box");
  assert.equal(Identity.isValidPackType("crate"), false);
  assert.equal(types.loose_bulk.concealedInPack, false);
  assert.match(types.loose_bulk.fallback, /receipt/);
  assert.match(types.loose_bulk.factoryInstruction, /no pack to hide a code inside/);
  assert.match(types.vial_ampoule.factoryInstruction, /no box to hide a code inside/);
  assert.ok(types.bottle_cap.factoryInstruction.includes("cap"));
  assert.ok(types.box.shopperInstruction.includes("seal"));
  assert.ok(types.label_scratch.shopperInstruction.includes("Scratch"));
});

test("concealed codes are 8 alphanumeric characters and unique", () => {
  const codes = Identity.generateConcealedCodes(100);
  assert.equal(codes.length, 100);
  assert.equal(new Set(codes).size, 100);
  for (const code of codes) {
    assert.equal(code.length, 8);
    assert.match(code, /^[A-Z0-9]{8}$/);
  }
  assert.equal(Identity.concealedCodeLength, 8);
});

test("concealed code hash is deterministic and verifies by hash", async () => {
  const serial = "SUNRHONELNE9GHGZMTAGR3N2";
  const hash = await Identity.concealedCodeHash(serial, "A1B2C3D4");
  assert.equal(hash, await Identity.concealedCodeHash(serial, "A1B2C3D4"));
  assert.equal(hash.length, 64);
  assert.equal(await Identity.verifyConcealedCode(serial, "A1B2C3D4", hash), true);
  assert.equal(await Identity.verifyConcealedCode(serial, "A1B2C3D5", hash), false);
  assert.equal(await Identity.verifyConcealedCode("ATLSOLIVBX21TQ998ZA5BYQA", "A1B2C3D4", hash), false);
  assert.equal(await Identity.verifyConcealedCode(serial, "SHORT", hash), false);
  assert.equal(await Identity.verifyConcealedCode(serial, "A1B2C3D4", null), null);
});

test("compiled contracts hold every required function, event, and error", () => {
  const artifacts = ["ProductRegistry", "ProductRegistryViews", "TrueOriginDirectory"].map(
    (name) =>
      JSON.parse(
        readFileSync(new URL(`../build/${name}.json`, import.meta.url), "utf8")
      )
  );
  for (const artifact of artifacts) {
    assert.ok(artifact.bytecode && artifact.bytecode.startsWith("0x"));
    assert.ok(artifact.bytecode.length > 2000, "bytecode looks too short");
  }
  const registry = artifacts[0];
  assert.ok(
    registry.bytecode.length / 2 - 1 <= 24576,
    "registry must fit under the 24KB Spurious Dragon limit"
  );
  const functions = artifacts
    .flatMap((a) => a.abi.filter((e) => e.type === "function").map((e) => e.name));
  const events = artifacts
    .flatMap((a) => a.abi.filter((e) => e.type === "event").map((e) => e.name));
  const errors = artifacts
    .flatMap((a) => a.abi.filter((e) => e.type === "error").map((e) => e.name));
  for (const name of [
    "registerProduct",
    "registerBatch",
    "registerMaker",
    "verifyMaker",
    "unverifyMaker",
    "certifyMaker",
    "requestVerification",
    "submitVerificationEvidence",
    "claimCompanyPrefix",
    "claimPrefix",
    "disputePrefix",
    "deactivateMaker",
    "makerVerificationLevel",
    "getMakerVerification",
    "getMakerProfile",
    "getMakers",
    "getMakerProducts",
    "productVerificationLevel",
    "getPrefixOwner",
    "makerInfo",
    "addEvent",
    "recordScan",
    "deactivateProduct",
    "deactivateBatch",
    "getProduct",
    "getEvents",
    "getBatchKeys",
    "verifyProduct",
    "isSerialUsed",
    "addMaker",
    "removeMaker",
    "validateGtin",
    "productKey",
    "serialHash",
    "birthMessageHash",
    "isAmoy",
    // v0.8
    "validateSerialChecksum",
    "registerProductWithConcealed",
    "registerBatchWithConcealed",
    "setConcealedCodeHash",
    "recordScanWithConcealed",
    "hasConcealedCodeHash",
    "approvePrefixClaim",
    "rejectPrefixClaim",
    "getPrefixClaimRequest",
    "transferOwnership",
    "acceptOwnership",
    "disableBootstrap",
    "pauseRegistrations",
    "unpauseRegistrations",
    "setPreviousRegistry",
    "registerMerkleRoot",
    "claimMerkleUnit",
    "merkleLeaf",
    "verifyMerkleProof",
    "makerCount",
    "makerProductCount",
    "eventCount",
    "batchKeyCount",
    "setRegistry",
    "latestRegistry",
  ]) {
    assert.ok(functions.includes(name), `missing function ${name}`);
  }
  for (const name of [
    "ProductRegistered",
    "EventAdded",
    "ScanRecorded",
    "ProductDeactivated",
    "MakerAdded",
    "MakerRemoved",
    "MakerRegistered",
    "MakerVerified",
    "MakerUnverified",
    "MakerCertified",
    "VerificationRequested",
    "VerificationEvidenceSubmitted",
    "PrefixClaimed",
    "PrefixClaimFiled",
    "PrefixDisputeResolved",
    "MakerDeactivated",
    "BatchRegistered",
    // v0.8
    "PrefixClaimRequested",
    "PrefixClaimRejected",
    "ConcealedCodeHashSet",
    "MerkleBatchRegistered",
    "MerkleUnitClaimed",
    "OwnershipTransferRequested",
    "OwnershipTransferred",
    "BootstrapDisabled",
    "RegistrationsPaused",
    "RegistrationsUnpaused",
    "PreviousRegistrySet",
    "RegistrySet",
  ]) {
    assert.ok(events.includes(name), `missing event ${name}`);
  }
  for (const name of [
    "NotOwner",
    "NotMaker",
    "MakerIsDeactivated",
    "InvalidSerial",
    "InvalidSignature",
    "AlreadyExists",
    "NotFound",
    "InvalidState",
    "Paused",
    "ProofMismatch",
    "ConcealedProofRequired",
  ]) {
    assert.ok(errors.includes(name), `missing custom error ${name}`);
  }
});

test("merkle leaf matches the on chain leaf rule", () => {
  const leaf = merkleLeaf(
    HONEY_GTIN,
    "SUNRHONELNE9GHGZMTAGR3N2",
    ethers.keccak256(ethers.toUtf8Bytes("birth record")),
    "HON2026A",
    1861920000
  );
  const expected = keccakAbi(
    ["string", "string", "bytes32", "string", "uint64"],
    [HONEY_GTIN, "SUNRHONELNE9GHGZMTAGR3N2", ethers.keccak256(ethers.toUtf8Bytes("birth record")), "HON2026A", 1861920000]
  );
  assert.equal(leaf, expected);
});

test("merkle tree proofs verify for 1, 2, 3, 5, 20, and 100 leaves", async () => {
  const serials = await Identity.generateWalletSerials("SUNR", "HONE", 100);
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  const leaves = serials.map((s) => merkleLeaf(HONEY_GTIN, s, productHash, "HON2026A", 1861920000));
  for (const n of [1, 2, 3, 5, 20, 100]) {
    const slice = leaves.slice(0, n);
    const { root, proofs } = buildMerkleTree(slice);
    assert.equal(proofs.length, n);
    for (let i = 0; i < n; i++) {
      assert.equal(verifyMerkleProof(root, slice[i], proofs[i]), true, `leaf ${i} of ${n} must verify`);
    }
  }
});

test("merkle proof fails for a tampered leaf, a tampered proof, and a wrong root", async () => {
  const serials = await Identity.generateWalletSerials("SUNR", "HONE", 4);
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  const leaves = serials.map((s) => merkleLeaf(HONEY_GTIN, s, productHash, "HON2026A", 1861920000));
  const { root, proofs } = buildMerkleTree(leaves);
  assert.equal(verifyMerkleProof(root, leaves[0], proofs[0]), true);
  const tamperedLeaf = merkleLeaf(HONEY_GTIN, serials[0], ethers.keccak256(ethers.toUtf8Bytes("other record")), "HON2026A", 1861920000);
  assert.equal(verifyMerkleProof(root, tamperedLeaf, proofs[0]), false);
  const tamperedProof = proofs[0].slice();
  tamperedProof[0] = ethers.keccak256(ethers.toUtf8Bytes("not a sibling"));
  assert.equal(verifyMerkleProof(root, leaves[0], tamperedProof), false);
  assert.equal(verifyMerkleProof(ethers.ZeroHash, leaves[0], proofs[0]), false);
  assert.equal(verifyMerkleProof(root, leaves[1], proofs[0]), false, "a proof for another leaf must not verify");
});

test("merkle tree rejects duplicate leaves", async () => {
  const serials = await Identity.generateWalletSerials("SUNR", "HONE", 2);
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  const leaf = merkleLeaf(HONEY_GTIN, serials[0], productHash, "HON2026A", 1861920000);
  assert.throws(() => buildMerkleTree([leaf, leaf]), /duplicate/);
  assert.throws(() => buildMerkleTree([]), /at least one leaf/);
});
