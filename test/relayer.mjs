// TrueOrigin relayer tests, v0.8. No network, no wallet funds,
// no deploy. The mock chain below spends no gas: it keeps
// makers, prefix owners, products, and scan counts in memory,
// and it verifies batch signatures recover to the producer
// wallet, exactly like the contract does.
// Run: node --test test/relayer.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unlink } from "node:fs/promises";
import { ethers } from "ethers";

// keccak256 over standard ABI encoding (Solidity abi.encode), not the
// packed encoding. Same helper as scripts/merkle-batch.mjs, kept local
// so this file stays independent. See the note there.
function keccakAbi(types, values) {
  return ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(types, values));
}
import {
  createRelayer,
  createStore,
  serializeStore,
  deserializeStore,
  CONTRACT_ADDRESS_DEFAULT,
  authBindMessage,
  isOriginAllowed,
  corsHeadersFor,
  productVerdict,
  isDomainAutoApproved,
} from "../relayer/handler.mjs";
import {
  encryptStoreText,
  decryptStoreText,
  isEncryptedStoreText,
  exportBackup,
  importBackup,
  generateStoreKeyHex,
} from "../relayer/store-crypto.mjs";
import { startRelayerServer } from "../relayer/server.mjs";
import { attestationMessage } from "../verification/labs.mjs";
import "../core/identity.js";

const Identity = globalThis.TrueOriginIdentity;
const ZERO = "0x0000000000000000000000000000000000000000";
const HONEY_GTIN = "09506000134352";
const APPROVED = ["sunrisebee.example", "atlasgrove.example"];

function createMockChain() {
  const state = {
    makers: new Map(),
    prefixOwner: new Map(),
    prefixClaims: new Map(),
    products: new Map(),
    fundCalls: [],
    batchCalls: [],
    scanCalls: [],
  };
  const chain = {
    relayerAddress: "0x1111111111111111111111111111111111111111",
    contractAddress: CONTRACT_ADDRESS_DEFAULT,
    state,
    async checkChainId() {},
    async getMakerLevel(address) {
      return state.makers.get(address)?.level ?? 0;
    },
    async isMaker(address) {
      const m = state.makers.get(address);
      return !!m && !m.deactivated;
    },
    async getMakerProfile(address) {
      const m = state.makers.get(address);
      const p = m?.profile || {};
      return {
        companyPrefix: p.companyPrefix || "",
        domain: p.domain || "",
        gs1Prefix: p.gs1Prefix || "",
        businessReg: p.businessReg || "",
      };
    },
    async isDeactivated(address) {
      return !!state.makers.get(address)?.deactivated;
    },
    async getPrefixOwner(prefix) {
      return state.prefixOwner.get(prefix) || ZERO;
    },
    async isSerialUsed(gtin, serial) {
      const p = state.products.get(gtin + "|" + serial);
      return p
        ? { exists: true, scanCount: p.scanCount, concealedUsed: p.concealedUsed }
        : { exists: false, scanCount: 0, concealedUsed: false };
    },
    async fund(address, amount) {
      state.fundCalls.push({ address, amount });
      return { hash: "0xfund000000000000000000000000000000000000000000000000000000000001", blockNumber: 1 };
    },
    async registerMaker(wallet, name) {
      state.makers.set(wallet.address, { level: 0, deactivated: false, name });
      return { hash: "0xmaker00000000000000000000000000000000000000000000000000000000001", blockNumber: 1 };
    },
    async requestVerification(wallet, evidenceHash, legalName, businessReg, gs1Prefix, domain, email) {
      const m = state.makers.get(wallet.address);
      if (!m) throw new Error("maker is not registered");
      m.level = 1;
      m.evidenceHash = evidenceHash;
      m.profile = { companyPrefix: "", domain, gs1Prefix, businessReg };
      return { hash: "0xverify0000000000000000000000000000000000000000000000000000000001", blockNumber: 1 };
    },
    async claimCompanyPrefix(wallet, companyPrefix, gs1Prefix, domainProofHash, gs1ProofHash) {
      const owner = state.prefixOwner.get(companyPrefix);
      if (owner && owner !== wallet.address) {
        throw new Error("TrueOrigin: prefix is already claimed, file a dispute with claimPrefix");
      }
      state.prefixOwner.set(companyPrefix, wallet.address);
      return { hash: "0xclaim000000000000000000000000000000000000000000000000000000000001", blockNumber: 1 };
    },
    async claimPrefix(wallet, companyPrefix, proofHash) {
      const owner = state.prefixOwner.get(companyPrefix);
      if (!owner) throw new Error("TrueOrigin: prefix was never claimed");
      if (owner === wallet.address) throw new Error("TrueOrigin: maker already owns this prefix");
      state.prefixClaims.set(companyPrefix, { claimant: wallet.address, proofHash, resolved: false, upheld: false });
      return { hash: "0xdispute0000000000000000000000000000000000000000000000000000000001", blockNumber: 1 };
    },
    // Owner only on chain. Here it is a test helper that mirrors
    // disputePrefix: an upheld dispute moves the prefix to the
    // claimant and deactivates the squatter maker and products.
    resolveDispute(companyPrefix, uphold) {
      const claim = state.prefixClaims.get(companyPrefix);
      if (!claim) throw new Error("no dispute claim is open for this prefix");
      claim.resolved = true;
      claim.upheld = uphold;
      if (!uphold) return;
      const squatter = state.prefixOwner.get(companyPrefix);
      state.prefixOwner.set(companyPrefix, claim.claimant);
      const maker = state.makers.get(squatter);
      if (maker) {
        maker.deactivated = true;
        maker.level = 0;
      }
      for (const [key, p] of state.products) {
        if (p.maker === squatter) p.deactivated = true;
      }
    },
    // Owner only on chain. Test helper that mirrors verifyMaker.
    setLevel(address, level) {
      const m = state.makers.get(address);
      if (!m) throw new Error("maker is not registered");
      m.level = level;
    },
    async registerBatch(wallet, units) {
      // Verify every signature recovers to the producer wallet,
      // exactly like the contract does.
      for (const u of units) {
        const messageHash = keccakAbi(
          ["string", "string", "bytes32", "string", "uint64", "address", "uint256"],
          [u.gtin, u.serial, u.productHash, u.batch, u.expiry, CONTRACT_ADDRESS_DEFAULT, 80002]
        );
        const recovered = ethers.verifyMessage(ethers.getBytes(messageHash), u.signature);
        assert.equal(recovered, wallet.address, "batch signature must recover to the producer wallet");
        const key = u.gtin + "|" + u.serial;
        assert.equal(state.products.has(key), false, "serial already registered");
        state.products.set(key, { scanCount: 0, concealedUsed: false, maker: wallet.address, concealedCodeHash: null });
      }
      state.batchCalls.push({ maker: wallet.address, count: units.length });
      return { hash: "0xbatch000000000000000000000000000000000000000000000000000000000001", blockNumber: 123 };
    },
    async registerBatchWithConcealed(wallet, units) {
      // Same as registerBatch, but the concealed code hash is
      // stored on chain with each unit, as the v0.9.2 contract
      // does. The handler only calls this one now.
      for (const u of units) {
        const messageHash = keccakAbi(
          ["string", "string", "bytes32", "string", "uint64", "address", "uint256"],
          [u.gtin, u.serial, u.productHash, u.batch, u.expiry, CONTRACT_ADDRESS_DEFAULT, 80002]
        );
        const recovered = ethers.verifyMessage(ethers.getBytes(messageHash), u.signature);
        assert.equal(recovered, wallet.address, "batch signature must recover to the producer wallet");
        const key = u.gtin + "|" + u.serial;
        assert.equal(state.products.has(key), false, "serial already registered");
        assert.ok(u.concealedCodeHash, "a concealed batch must carry a hash per unit");
        state.products.set(key, { scanCount: 0, concealedUsed: false, maker: wallet.address, concealedCodeHash: u.concealedCodeHash });
      }
      state.batchCalls.push({ maker: wallet.address, count: units.length });
      return { hash: "0xbatch000000000000000000000000000000000000000000000000000000000001", blockNumber: 123 };
    },
    async hasConcealedCodeHash(gtin, serial) {
      const p = state.products.get(gtin + "|" + serial);
      return !!p?.concealedCodeHash;
    },
    async recordScan(gtin, serial, place, concealedCheck) {
      const key = gtin + "|" + serial;
      const p = state.products.get(key);
      if (!p) throw new Error("TrueOrigin: product is not registered");
      // v0.9.2: mirrors the contract. A concealed check through
      // recordScan always reverts now, even with no stored hash.
      // The legacy flag path is gone.
      if (concealedCheck) throw new Error("ConcealedProofRequired");
      p.scanCount += 1;
      state.scanCalls.push({ gtin, serial, place, concealedCheck });
      return { hash: "0xscan000000000000000000000000000000000000000000000000000000000001", scanCount: p.scanCount, concealedAlreadyUsed: false };
    },
    async recordScanWithConcealed(gtin, serial, place, code) {
      // Mirrors the contract: sha256(serial "|" code) against the
      // hash stored at registration. No hash, or a wrong code,
      // reverts and changes nothing.
      const key = gtin + "|" + serial;
      const p = state.products.get(key);
      if (!p) throw new Error("TrueOrigin: product is not registered");
      if (!p.concealedCodeHash) throw new Error("NoConcealedHash");
      const hash = "0x" + createHash("sha256").update(serial + "|" + code).digest("hex");
      const stored = String(p.concealedCodeHash).toLowerCase().replace(/^0x/, "");
      if (hash.toLowerCase().replace(/^0x/, "") !== stored) throw new Error("ProofMismatch");
      const alreadyUsed = p.concealedUsed;
      if (!alreadyUsed) p.concealedUsed = true;
      p.scanCount += 1;
      state.scanCalls.push({ gtin, serial, place, concealedCheck: true });
      return { hash: "0xscan000000000000000000000000000000000000000000000000000000000001", scanCount: p.scanCount, concealedAlreadyUsed: alreadyUsed };
    },
  };
  return chain;
}

function makeRelayer(config = {}) {
  const chain = createMockChain();
  const relayer = createRelayer({
    chain,
    store: config.store || createStore(),
    // v0.8.1: the allowlist is optional only, an empty list
    // refuses nothing. Tests that need the old list pass it in,
    // tests for automatic approval pass [].
    approvedDomains: config.approvedDomains !== undefined ? config.approvedDomains : APPROVED,
    dailySpendCapPol: config.dailySpendCapPol,
    allowedOrigins: config.allowedOrigins,
    // v0.8-verify: injected check lookups, so tests never touch
    // the network, and the operator key for the review queue.
    checksOverrides: config.checksOverrides,
    operatorKey: config.operatorKey,
  });
  return { chain, relayer };
}

let ipCounter = 0;
async function call(relayer, method, path, body, origin) {
  ipCounter += 1;
  return relayer.handle(method, path, body, "test-ip-" + ipCounter, origin);
}

// Signed challenge auth, v0.8. A producer wallet is a wallet
// the producer controls. It signs the bind message once at
// registration, then signs a fresh challenge per write.
async function registerBoundMaker(relayer, { name, email, domain, companyPrefix }) {
  const wallet = ethers.Wallet.createRandom();
  const authSignature = await wallet.signMessage(
    authBindMessage(email.toLowerCase(), wallet.address)
  );
  const res = await call(relayer, "POST", "/register-maker", {
    name,
    email,
    domain,
    companyPrefix,
    authAddress: wallet.address,
    authSignature,
  });
  assert.equal(res.status, 200, JSON.stringify(res.json));
  assert.equal(res.json.authAddress, wallet.address.toLowerCase());
  return { wallet, authAddress: wallet.address, makerAddress: res.json.makerAddress };
}

async function authed(relayer, path, body, wallet, email) {
  const challenge = await call(relayer, "POST", "/auth-challenge", { email });
  assert.equal(challenge.status, 200, JSON.stringify(challenge.json));
  const signature = await wallet.signMessage(challenge.json.message);
  return call(relayer, "POST", path, {
    ...body,
    auth: { nonce: challenge.json.nonce, signature },
  });
}

function batchBody(email, overrides = {}) {
  return {
    email,
    makerName: "Sunrise Bee Farm",
    makerLocation: "Ilorin, Nigeria",
    product: "Wildflower Honey 500g",
    gtin: HONEY_GTIN,
    batch: "HON2026A",
    produced: "20 Nov 2026",
    expiry: "20 Nov 2028",
    labResult: "Passed. Moisture 17.2 percent.",
    companyPrefix: "SUNR",
    productPrefix: "HONE",
    packType: "bottle_cap",
    count: 3,
    ...overrides,
  };
}

test("health endpoint returns the relayer identity, contract, and spend cap", async () => {
  const { relayer } = makeRelayer();
  const res = await call(relayer, "GET", "/health", null);
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
  assert.equal(res.json.service, "trueorigin-relayer");
  assert.equal(res.json.version, "0.9.3");
  assert.equal(res.json.chainId, 80002);
  assert.equal(res.json.contract, CONTRACT_ADDRESS_DEFAULT);
  assert.equal(res.json.authRequired, true);
  assert.equal(res.json.dailySpendCapPol, "1.0");
  assert.equal(res.json.spendTodayPol, "0.0");
  assert.equal(res.json.dailySpendRemainingPol, "1.0");
});

test("register-maker creates a custodial maker account, level 0, and is idempotent", async () => {
  const { relayer, chain } = makeRelayer();
  const res = await call(relayer, "POST", "/register-maker", {
    name: "Sunrise Bee Farm",
    email: "hello@sunrisebee.example",
    domain: "sunrisebee.example",
    companyPrefix: "SUNR",
    gs1Prefix: "9506000",
    businessReg: "RC123456",
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
  assert.equal(res.json.level, 0);
  assert.equal(res.json.authAddress, null);
  assert.match(res.json.makerAddress, /^0x[0-9a-fA-F]{40}$/);
  assert.ok(res.json.txHash.startsWith("0x"));
  assert.equal(res.json.alreadyRegistered, false);
  assert.equal(chain.state.makers.get(res.json.makerAddress).level, 0);
  assert.equal(chain.state.fundCalls.length, 1);
  const again = await call(relayer, "POST", "/register-maker", {
    name: "Sunrise Bee Farm",
    email: "hello@sunrisebee.example",
    domain: "sunrisebee.example",
    companyPrefix: "SUNR",
  });
  assert.equal(again.json.alreadyRegistered, true);
  assert.equal(again.json.makerAddress, res.json.makerAddress);
  assert.equal(chain.state.fundCalls.length, 1, "second call must not fund a new wallet");
});

test("register-maker rejects a bad email and a domain mismatch, but any domain can register, v0.8.1 automatic approval", async () => {
  const { relayer } = makeRelayer({ approvedDomains: [] });
  const badEmail = await call(relayer, "POST", "/register-maker", {
    name: "X", email: "not-an-email", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  assert.equal(badEmail.status, 400);
  assert.equal(badEmail.json.error, "invalid-email");
  const mismatch = await call(relayer, "POST", "/register-maker", {
    name: "X", email: "hello@other.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  assert.equal(mismatch.status, 400);
  // v0.8.1: no allowlist gate. A domain that was never listed
  // can register, it just starts Unverified, level 0, with no
  // Live batch and no Green until it is verified.
  const fresh = await call(relayer, "POST", "/register-maker", {
    name: "X", email: "hello@scammer.example", domain: "scammer.example", companyPrefix: "SUNR",
  });
  assert.equal(fresh.status, 200, JSON.stringify(fresh.json));
  assert.equal(fresh.json.level, 0);
});

test("register-maker binds a producer wallet only with a valid bind signature", async () => {
  const { relayer } = makeRelayer();
  const wallet = ethers.Wallet.createRandom();
  const bad = await call(relayer, "POST", "/register-maker", {
    name: "Sunrise Bee Farm",
    email: "bind@sunrisebee.example",
    domain: "sunrisebee.example",
    companyPrefix: "SUNR",
    authAddress: wallet.address,
    authSignature: await ethers.Wallet.createRandom().signMessage("not the bind message"),
  });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error, "auth-invalid-signature");
  const incomplete = await call(relayer, "POST", "/register-maker", {
    name: "Sunrise Bee Farm",
    email: "bind2@sunrisebee.example",
    domain: "sunrisebee.example",
    companyPrefix: "SUNR",
    authAddress: wallet.address,
  });
  assert.equal(incomplete.status, 400);
  assert.equal(incomplete.json.error, "auth-bind-incomplete");
});

test("a Live batch from an Unverified maker is rejected, and no batch is registered", async () => {
  const { relayer, chain } = makeRelayer();
  const { wallet } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "fresh@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const res = await authed(relayer, "/register-batch", batchBody("fresh@sunrisebee.example"), wallet, "fresh@sunrisebee.example");
  assert.equal(res.status, 403);
  assert.equal(res.json.error, "maker-not-verified");
  assert.match(res.json.detail, /Verified or Certified/);
  assert.equal(chain.state.batchCalls.length, 0, "no batch transaction was sent");
  assert.equal(chain.state.products.size, 0);
});

test("a test batch from an Unverified maker succeeds, test only, Amber never Green", async () => {
  const { relayer, chain } = makeRelayer();
  const { wallet } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "tester@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const res = await authed(relayer, "/register-batch", batchBody("tester@sunrisebee.example", { mode: "test" }), wallet, "tester@sunrisebee.example");
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
  assert.equal(res.json.mode, "test");
  assert.equal(res.json.testOnly, true);
  assert.equal(res.json.verdict, "Amber");
  assert.equal(res.json.serials.length, 3);
  assert.equal(res.json.concealedCodes.length, 3);
  assert.equal(res.json.packType, "bottle_cap");
  assert.equal(res.json.placement, "Under the cap");
  assert.ok(res.json.txHash.startsWith("0x"));
  assert.equal(res.json.makerLevel, 0);
  assert.match(res.json.note, /Test only/);
  for (const serial of res.json.serials) {
    const parsed = await Identity.verifySerialChecksum(serial);
    assert.equal(parsed.checksumValid, true);
  }
  for (let i = 0; i < 3; i++) {
    assert.equal(
      await Identity.verifyConcealedCode(res.json.serials[i], res.json.concealedCodes[i], res.json.concealedCodeHashes[i]),
      true
    );
  }
  assert.equal(chain.state.products.size, 3);
});

test("submit-verification moves a maker to Pending, and a Live batch is still rejected", async () => {
  const { relayer, chain } = makeRelayer();
  const { wallet, makerAddress } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "verify@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const evidenceHash = "0x" + "ab".repeat(32);
  const submitted = await authed(relayer, "/submit-verification", {
    email: "verify@sunrisebee.example",
    evidenceHash,
    legalName: "Sunrise Bee Farm Ltd",
    businessReg: "RC123456",
    gs1Prefix: "9506000",
    domain: "sunrisebee.example",
  }, wallet, "verify@sunrisebee.example");
  assert.equal(submitted.status, 200);
  assert.equal(submitted.json.level, 1);
  assert.equal(chain.state.makers.get(makerAddress).level, 1);
  const live = await authed(relayer, "/register-batch", batchBody("verify@sunrisebee.example"), wallet, "verify@sunrisebee.example");
  assert.equal(live.status, 403);
  assert.equal(live.json.error, "maker-not-verified");
});

test("a Live batch succeeds only after verification and a prefix claim by that maker", async () => {
  const { relayer, chain } = makeRelayer();
  const { wallet, makerAddress } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "live@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const address = makerAddress;
  // Unclaimed prefix is rejected for Live use.
  chain.setLevel(address, 2);
  const unclaimed = await authed(relayer, "/register-batch", batchBody("live@sunrisebee.example"), wallet, "live@sunrisebee.example");
  assert.equal(unclaimed.status, 403);
  assert.equal(unclaimed.json.error, "prefix-not-claimed");
  // Claim the prefix, then the Live batch goes through.
  const claimed = await authed(relayer, "/claim-prefix", {
    email: "live@sunrisebee.example", companyPrefix: "SUNR", gs1Prefix: "9506000",
  }, wallet, "live@sunrisebee.example");
  assert.equal(claimed.status, 200);
  assert.equal(claimed.json.owner, address);
  const live = await authed(relayer, "/register-batch", batchBody("live@sunrisebee.example"), wallet, "live@sunrisebee.example");
  assert.equal(live.status, 200);
  assert.equal(live.json.mode, "live");
  assert.equal(live.json.testOnly, false);
  assert.equal(live.json.verdict, "Green");
  assert.equal(live.json.makerLevel, 2);
  assert.match(live.json.note, /Verified/);
  assert.equal(chain.state.batchCalls.length, 1);
});

test("a Live batch with VAT, US state, and ticker supplied runs the new registry fields through the gate", async () => {
  const { relayer, chain } = makeRelayer();
  const { wallet, makerAddress } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "fields@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  chain.setLevel(makerAddress, 2);
  const claimed = await authed(relayer, "/claim-prefix", {
    email: "fields@sunrisebee.example", companyPrefix: "SUNR", gs1Prefix: "9506000",
  }, wallet, "fields@sunrisebee.example");
  assert.equal(claimed.status, 200);
  // No LEI is supplied here, so no network call is made: the
  // maker has no country set, so the registry check is manual,
  // which does not block a maker a human already verified.
  // The fields must be accepted and the verification block
  // returned, with the registry check listed as manual.
  const live = await authed(relayer, "/register-batch", batchBody("fields@sunrisebee.example", {
    vatNumber: "DE136743193", usState: "CA", ticker: "AAPL",
  }), wallet, "fields@sunrisebee.example");
  assert.equal(live.status, 200);
  assert.equal(live.json.mode, "live");
  assert.equal(live.json.verdict, "Green");
  assert.ok(Array.isArray(live.json.verification.checks));
  // The supplied fields are echoed back by the verification
  // result, which proves they reached runAllChecks.
  assert.equal(live.json.verification.vatNumber, "DE136743193");
  assert.equal(live.json.verification.usState, "CA");
  const registry = live.json.verification.checks.find((c) => c.check === "registry");
  assert.ok(registry, "registry check is listed");
  assert.equal(registry.result, "manual");
  assert.equal(live.json.verification.humanReviewRequired, true);
});

test("a duplicate prefix claim is rejected, and a Live batch with another maker prefix is rejected", async () => {
  const { relayer, chain } = makeRelayer();
  const first = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "first@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  chain.setLevel(first.makerAddress, 2);
  const claimed = await authed(relayer, "/claim-prefix", {
    email: "first@sunrisebee.example", companyPrefix: "SUNR", gs1Prefix: "9506000",
  }, first.wallet, "first@sunrisebee.example");
  assert.equal(claimed.status, 200);
  const second = await registerBoundMaker(relayer, {
    name: "Copy Farm", email: "copy@atlasgrove.example", domain: "atlasgrove.example", companyPrefix: "SUNR",
  });
  chain.setLevel(second.makerAddress, 2);
  const duplicate = await authed(relayer, "/claim-prefix", {
    email: "copy@atlasgrove.example", companyPrefix: "SUNR", gs1Prefix: "9506001",
  }, second.wallet, "copy@atlasgrove.example");
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.json.error, "prefix-already-claimed");
  const live = await authed(relayer, "/register-batch", batchBody("copy@atlasgrove.example"), second.wallet, "copy@atlasgrove.example");
  assert.equal(live.status, 409);
  assert.equal(live.json.error, "prefix-already-claimed");
});

test("a dispute upheld by the owner deactivates the squatter maker and their products", async () => {
  const { relayer, chain } = makeRelayer();
  const squatter = await registerBoundMaker(relayer, {
    name: "Fake Sunrise", email: "squat@atlasgrove.example", domain: "atlasgrove.example", companyPrefix: "SUNR",
  });
  await authed(relayer, "/claim-prefix", {
    email: "squat@atlasgrove.example", companyPrefix: "SUNR", gs1Prefix: "9506001",
  }, squatter.wallet, "squat@atlasgrove.example");
  // The squatter can only test, never go Live, while Unverified.
  const testBatch = await authed(relayer, "/register-batch", batchBody("squat@atlasgrove.example", { mode: "test" }), squatter.wallet, "squat@atlasgrove.example");
  assert.equal(testBatch.status, 200);
  const real = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "real@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const proofHash = "0x" + "cd".repeat(32);
  const filed = await authed(relayer, "/dispute-prefix", {
    email: "real@sunrisebee.example", companyPrefix: "SUNR", proofHash,
  }, real.wallet, "real@sunrisebee.example");
  assert.equal(filed.status, 200);
  assert.match(filed.json.note, /owner can resolve/);
  // Owner upholds the dispute, mirroring disputePrefix on chain.
  chain.resolveDispute("SUNR", true);
  assert.equal(chain.state.prefixOwner.get("SUNR"), real.makerAddress);
  assert.equal(chain.state.makers.get(squatter.makerAddress).deactivated, true);
  const blocked = await authed(relayer, "/register-batch", batchBody("squat@atlasgrove.example", { mode: "test" }), squatter.wallet, "squat@atlasgrove.example");
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json.error, "maker-deactivated");
});

test("register-batch validates GTIN, count, pack type, and expiry before any chain call", async () => {
  const { relayer, chain } = makeRelayer();
  const badGtin = await call(relayer, "POST", "/register-batch", batchBody("v1@sunrisebee.example", { gtin: "09506000134353" }));
  assert.equal(badGtin.status, 400);
  assert.equal(badGtin.json.error, "invalid-gtin");
  const badCount = await call(relayer, "POST", "/register-batch", batchBody("v2@sunrisebee.example", { count: 21 }));
  assert.equal(badCount.status, 400);
  assert.equal(badCount.json.error, "invalid-count");
  const badPack = await call(relayer, "POST", "/register-batch", batchBody("v3@sunrisebee.example", { packType: "crate" }));
  assert.equal(badPack.status, 400);
  assert.equal(badPack.json.error, "invalid-pack-type");
  const badExpiry = await call(relayer, "POST", "/register-batch", batchBody("v4@sunrisebee.example", { expiry: "20 Nov 2020" }));
  assert.equal(badExpiry.status, 400);
  assert.equal(badExpiry.json.error, "invalid-expiry");
  assert.equal(chain.state.batchCalls.length, 0);
});

test("record-scan records a known serial on chain and rejects an unknown serial and a bad checksum", async () => {
  const { relayer } = makeRelayer();
  const { wallet } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "scan@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const batch = await authed(relayer, "/register-batch", batchBody("scan@sunrisebee.example", { mode: "test" }), wallet, "scan@sunrisebee.example");
  const serial = batch.json.serials[0];
  const recorded = await call(relayer, "POST", "/record-scan", { gtin: HONEY_GTIN, serial, place: "Paris, France" });
  assert.equal(recorded.status, 200);
  assert.equal(recorded.json.scanCount, 1);
  assert.ok(recorded.json.txHash.startsWith("0x"));
  const again = await call(relayer, "POST", "/record-scan", { gtin: HONEY_GTIN, serial, place: "London, United Kingdom" });
  assert.equal(again.json.scanCount, 2);
  const unknown = await call(relayer, "POST", "/record-scan", { gtin: HONEY_GTIN, serial: "HON2026A999" });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.json.error, "not-registered");
  const badSerial = await Identity.generateWalletSerial("SUNR", "HONE");
  const flipped = badSerial.slice(0, 21) + (badSerial[21] === "A" ? "B" : "A") + badSerial.slice(22);
  const badChecksum = await call(relayer, "POST", "/record-scan", { gtin: HONEY_GTIN, serial: flipped });
  assert.equal(badChecksum.status, 400);
  assert.equal(badChecksum.json.error, "checksum-mismatch");
});

test("use-concealed rejects a wrong code, records a right code on chain, and rejects the second use", async () => {
  const { relayer, chain } = makeRelayer();
  const { wallet } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "concealed@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const batch = await authed(relayer, "/register-batch", batchBody("concealed@sunrisebee.example", { mode: "test" }), wallet, "concealed@sunrisebee.example");
  const serial = batch.json.serials[0];
  const rightCode = batch.json.concealedCodes[0];
  const wrongCode = rightCode === "AAAAAAAA" ? "BBBBBBBB" : "AAAAAAAA";
  const wrong = await call(relayer, "POST", "/use-concealed", {
    gtin: HONEY_GTIN, serial, code: wrongCode, place: "Lagos, Nigeria", packType: "bottle_cap",
  });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.json.error, "concealed-mismatch");
  assert.equal(chain.state.scanCalls.length, 0, "a wrong code must not spend gas");
  const first = await call(relayer, "POST", "/use-concealed", {
    gtin: HONEY_GTIN, serial, code: rightCode, place: "Lagos, Nigeria", packType: "bottle_cap",
  });
  assert.equal(first.status, 200);
  assert.equal(first.json.status, "first-use");
  assert.equal(first.json.hashVerified, true);
  assert.equal(first.json.scanCount, 1);
  assert.ok(first.json.txHash.startsWith("0x"));
  const second = await call(relayer, "POST", "/use-concealed", {
    gtin: HONEY_GTIN, serial, code: rightCode, place: "Abuja, Nigeria", packType: "bottle_cap",
  });
  assert.equal(second.status, 409);
  assert.equal(second.json.error, "already-used");
  assert.equal(chain.state.scanCalls.length, 1, "a duplicate use must not spend gas");
});

test("use-concealed refuses a unit registered without a concealed hash on chain", async () => {
  // v0.9.2: the legacy recordScan flag path is gone. A unit with no
  // stored hash cannot be checked at all, and the check must not
  // burn the flag or spend gas.
  const { relayer, chain } = makeRelayer();
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  chain.state.products.set(HONEY_GTIN + "|" + serial, { scanCount: 0, concealedUsed: false, maker: "0x2222222222222222222222222222222222222222", concealedCodeHash: null });
  const res = await call(relayer, "POST", "/use-concealed", {
    gtin: HONEY_GTIN, serial, code: "A1B2C3D4", place: "Lagos, Nigeria", packType: "box",
  });
  assert.equal(res.status, 409);
  assert.equal(res.json.error, "no-concealed-hash");
  assert.equal(chain.state.scanCalls.length, 0, "a refused check must not spend gas");
  const used = await chain.isSerialUsed(HONEY_GTIN, serial);
  assert.equal(used.concealedUsed, false, "the flag must not be burned without proof");
});

test("use-concealed verifies a wallet registered batch against the on chain hash, with no relayer store entry", async () => {
  // v0.9.2: a batch registered through a wallet stores its hash on
  // chain since the producer page switched to
  // registerBatchWithConcealed. The relayer has no local copy, so
  // the contract is the authority: a wrong code reverts there, and
  // a right code records first use.
  const { relayer, chain } = makeRelayer();
  const wallet = ethers.Wallet.createRandom();
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  const code = "A1B2C3D4";
  const concealedCodeHash = "0x" + createHash("sha256").update(serial + "|" + code).digest("hex");
  const productHash = ethers.keccak256(ethers.toUtf8Bytes("birth record"));
  const expiry = 1861920000;
  const messageHash = keccakAbi(
    ["string", "string", "bytes32", "string", "uint64", "address", "uint256"],
    [HONEY_GTIN, serial, productHash, "HON2026A", expiry, CONTRACT_ADDRESS_DEFAULT, 80002]
  );
  const signature = await wallet.signMessage(ethers.getBytes(messageHash));
  await chain.registerBatchWithConcealed(wallet, [{
    gtin: HONEY_GTIN, serial, productHash, batch: "HON2026A", expiry, signature, concealedCodeHash,
  }]);
  const wrong = await call(relayer, "POST", "/use-concealed", {
    gtin: HONEY_GTIN, serial, code: "ZZZZZZZZ", place: "Lagos, Nigeria", packType: "box",
  });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.json.error, "concealed-mismatch");
  const first = await call(relayer, "POST", "/use-concealed", {
    gtin: HONEY_GTIN, serial, code, place: "Lagos, Nigeria", packType: "box",
  });
  assert.equal(first.status, 200);
  assert.equal(first.json.status, "first-use");
  assert.equal(first.json.hashVerified, true);
  assert.equal(first.json.scanCount, 1);
});

test("concealed attempts are rate limited per serial", async () => {
  const { relayer } = makeRelayer();
  const { wallet } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "limit@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const batch = await authed(relayer, "/register-batch", batchBody("limit@sunrisebee.example", { mode: "test" }), wallet, "limit@sunrisebee.example");
  const serial = batch.json.serials[0];
  // Five wrong attempts are allowed, the sixth is rate limited.
  // Each call uses its own IP so only the per serial limit trips.
  for (let i = 0; i < 5; i++) {
    const res = await call(relayer, "POST", "/use-concealed", {
      gtin: HONEY_GTIN, serial, code: "ZZZZZZZZ", place: "Lagos, Nigeria",
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.error, "concealed-mismatch");
  }
  const limited = await call(relayer, "POST", "/use-concealed", {
    gtin: HONEY_GTIN, serial, code: "ZZZZZZZZ", place: "Lagos, Nigeria",
  });
  assert.equal(limited.status, 429);
  assert.equal(limited.json.error, "rate-limited");
});

test("unknown endpoints return 404 and GET on a POST endpoint returns 405", async () => {
  const { relayer } = makeRelayer();
  const missing = await call(relayer, "POST", "/no-such-endpoint", {});
  assert.equal(missing.status, 404);
  const wrongMethod = await call(relayer, "GET", "/register-batch", null);
  assert.equal(wrongMethod.status, 405);
});

test("the relayer works over real HTTP, end to end, with the mock chain", async () => {
  const { chain, relayer } = makeRelayer();
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw.trim() ? JSON.parse(raw) : null;
    const result = await relayer.handle(req.method, new URL(req.url, "http://localhost").pathname, body, "127.0.0.1");
    res.writeHead(result.status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(result.json));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/register-maker`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Sunrise Bee Farm",
        email: "http@sunrisebee.example",
        domain: "sunrisebee.example",
        companyPrefix: "SUNR",
      }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.level, 0);
    assert.equal(chain.state.makers.has(json.makerAddress), true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// v0.8: signed challenge auth.

test("signed challenge: only the bound wallet can write, a nonce is single use", async () => {
  const { relayer, chain } = makeRelayer();
  const { wallet } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "auth@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const evidenceHash = "0x" + "ab".repeat(32);
  const verificationBody = {
    email: "auth@sunrisebee.example",
    evidenceHash,
    legalName: "Sunrise Bee Farm Ltd",
    businessReg: "RC123456",
    gs1Prefix: "9506000",
    domain: "sunrisebee.example",
  };
  // No auth at all is rejected, and spends no gas.
  const missing = await call(relayer, "POST", "/submit-verification", verificationBody);
  assert.equal(missing.status, 401);
  assert.equal(missing.json.error, "auth-missing");
  // A signature from a different wallet is rejected.
  const attacker = ethers.Wallet.createRandom();
  const attackerSigned = await authed(relayer, "/submit-verification", verificationBody, attacker, "auth@sunrisebee.example");
  assert.equal(attackerSigned.status, 401);
  assert.equal(attackerSigned.json.error, "auth-invalid-signature");
  // A correct signature works once, and the same nonce replayed fails.
  const challenge = await call(relayer, "POST", "/auth-challenge", { email: "auth@sunrisebee.example" });
  assert.equal(challenge.status, 200);
  assert.equal(typeof challenge.json.nonce, "string");
  assert.equal(challenge.json.authAddress, wallet.address.toLowerCase());
  const signature = await wallet.signMessage(challenge.json.message);
  const auth = { nonce: challenge.json.nonce, signature };
  const first = await call(relayer, "POST", "/submit-verification", { ...verificationBody, auth });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.equal(first.json.level, 1);
  const replay = await call(relayer, "POST", "/submit-verification", { ...verificationBody, auth });
  assert.equal(replay.status, 401);
  assert.equal(replay.json.error, "auth-invalid-nonce");
});

test("an expired challenge is rejected", async () => {
  const { relayer } = makeRelayer();
  const { wallet } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "expired@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const challenge = await call(relayer, "POST", "/auth-challenge", { email: "expired@sunrisebee.example" });
  assert.equal(challenge.status, 200);
  // Expire the stored nonce, as if 10 minutes had passed.
  const stored = relayer.store.authNonces.get("expired@sunrisebee.example");
  stored.expiresAt = Date.now() - 1000;
  const signature = await wallet.signMessage(challenge.json.message);
  const res = await call(relayer, "POST", "/submit-verification", {
    email: "expired@sunrisebee.example",
    evidenceHash: "0x" + "ab".repeat(32),
    legalName: "Sunrise Bee Farm Ltd",
    businessReg: "RC123456",
    gs1Prefix: "9506000",
    domain: "sunrisebee.example",
    auth: { nonce: challenge.json.nonce, signature },
  });
  assert.equal(res.status, 401);
  assert.equal(res.json.error, "auth-expired");
});

test("auth-challenge returns 404 for an unknown email and 409 for an unbound producer", async () => {
  const { relayer } = makeRelayer();
  const unknown = await call(relayer, "POST", "/auth-challenge", { email: "nobody@sunrisebee.example" });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.json.error, "maker-not-found");
  await call(relayer, "POST", "/register-maker", {
    name: "Sunrise Bee Farm", email: "unbound@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const unbound = await call(relayer, "POST", "/auth-challenge", { email: "unbound@sunrisebee.example" });
  assert.equal(unbound.status, 409);
  assert.equal(unbound.json.error, "auth-not-configured");
});

test("bind-auth binds an unbound producer, refuses a steal, and allows rotation with the old wallet", async () => {
  const { relayer } = makeRelayer();
  await call(relayer, "POST", "/register-maker", {
    name: "Sunrise Bee Farm", email: "bindme@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const walletA = ethers.Wallet.createRandom();
  const walletB = ethers.Wallet.createRandom();
  const badBind = await call(relayer, "POST", "/bind-auth", {
    email: "bindme@sunrisebee.example",
    authAddress: walletA.address,
    authSignature: await walletB.signMessage(authBindMessage("bindme@sunrisebee.example", walletA.address)),
  });
  assert.equal(badBind.status, 400);
  assert.equal(badBind.json.error, "auth-invalid-signature");
  const bound = await call(relayer, "POST", "/bind-auth", {
    email: "bindme@sunrisebee.example",
    authAddress: walletA.address,
    authSignature: await walletA.signMessage(authBindMessage("bindme@sunrisebee.example", walletA.address)),
  });
  assert.equal(bound.status, 200);
  assert.equal(bound.json.authAddress, walletA.address.toLowerCase());
  // A second wallet cannot steal the binding without the old wallet.
  const steal = await call(relayer, "POST", "/bind-auth", {
    email: "bindme@sunrisebee.example",
    authAddress: walletB.address,
    authSignature: await walletB.signMessage(authBindMessage("bindme@sunrisebee.example", walletB.address)),
  });
  assert.equal(steal.status, 401);
  assert.equal(steal.json.error, "auth-missing");
  // Rotation works with a challenge signed by the old wallet.
  const challenge = await call(relayer, "POST", "/auth-challenge", { email: "bindme@sunrisebee.example" });
  const rotationAuth = {
    nonce: challenge.json.nonce,
    signature: await walletA.signMessage(challenge.json.message),
  };
  const rotated = await call(relayer, "POST", "/bind-auth", {
    email: "bindme@sunrisebee.example",
    authAddress: walletB.address,
    authSignature: await walletB.signMessage(authBindMessage("bindme@sunrisebee.example", walletB.address)),
    auth: rotationAuth,
  });
  assert.equal(rotated.status, 200);
  assert.equal(rotated.json.authAddress, walletB.address.toLowerCase());
  // The new wallet can now write, the old one cannot.
  const withNew = await authed(relayer, "/submit-verification", {
    email: "bindme@sunrisebee.example",
    evidenceHash: "0x" + "ab".repeat(32),
    legalName: "Sunrise Bee Farm Ltd",
    businessReg: "RC123456",
    gs1Prefix: "9506000",
    domain: "sunrisebee.example",
  }, walletB, "bindme@sunrisebee.example");
  assert.equal(withNew.status, 200);
});

test("knowing a producer email alone cannot register a batch as that producer", async () => {
  const { relayer, chain } = makeRelayer();
  const { wallet } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "victim@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  assert.equal(chain.state.fundCalls.length, 1, "only the maker creation funded anything");
  // Email only, no signature: rejected before any chain call.
  const emailOnly = await call(relayer, "POST", "/register-batch", batchBody("victim@sunrisebee.example", { mode: "test" }));
  assert.equal(emailOnly.status, 401);
  assert.equal(emailOnly.json.error, "auth-missing");
  assert.equal(chain.state.batchCalls.length, 0);
  assert.equal(chain.state.fundCalls.length, 1);
  // A signature from an attacker wallet is rejected too.
  const attacker = ethers.Wallet.createRandom();
  const forged = await authed(relayer, "/register-batch", batchBody("victim@sunrisebee.example", { mode: "test" }), attacker, "victim@sunrisebee.example");
  assert.equal(forged.status, 401);
  assert.equal(forged.json.error, "auth-invalid-signature");
  assert.equal(chain.state.batchCalls.length, 0);
  assert.equal(chain.state.fundCalls.length, 1);
  // An unknown email with no bind is rejected, and no maker is created for it.
  const squat = await call(relayer, "POST", "/register-batch", batchBody("new@sunrisebee.example", { mode: "test" }));
  assert.equal(squat.status, 403);
  assert.equal(squat.json.error, "auth-required");
  assert.equal(chain.state.fundCalls.length, 1);
  assert.equal(relayer.store.producers.has("new@sunrisebee.example"), false);
  // The real producer, with a signature, still works.
  const real = await authed(relayer, "/register-batch", batchBody("victim@sunrisebee.example", { mode: "test" }), wallet, "victim@sunrisebee.example");
  assert.equal(real.status, 200);
});

test("register-batch can bind a wallet and create the maker in the same call", async () => {
  const { relayer, chain } = makeRelayer();
  const wallet = ethers.Wallet.createRandom();
  const email = "bootstrap@sunrisebee.example";
  const authSignature = await wallet.signMessage(authBindMessage(email, wallet.address));
  const res = await call(relayer, "POST", "/register-batch", batchBody(email, {
    mode: "test",
    authAddress: wallet.address,
    authSignature,
  }));
  assert.equal(res.status, 200, JSON.stringify(res.json));
  assert.equal(res.json.testOnly, true);
  assert.equal(relayer.store.producers.get(email).authAddress, wallet.address.toLowerCase());
  assert.equal(chain.state.batchCalls.length, 1);
});

test("an Unverified product can never be Green, whatever the relayer is asked to do", async () => {
  // The verdict rule itself, every combination that matters.
  assert.equal(productVerdict({ level: 0, mode: "live", prefixOwned: true, deactivated: false }), "Amber");
  assert.equal(productVerdict({ level: 0, mode: "test", prefixOwned: false, deactivated: false }), "Amber");
  assert.equal(productVerdict({ level: 1, mode: "live", prefixOwned: true, deactivated: false }), "Amber");
  assert.equal(productVerdict({ level: 2, mode: "test", prefixOwned: true, deactivated: false }), "Amber");
  assert.equal(productVerdict({ level: 2, mode: "live", prefixOwned: false, deactivated: false }), "Amber");
  assert.equal(productVerdict({ level: 2, mode: "live", prefixOwned: true, deactivated: false }), "Green");
  assert.equal(productVerdict({ level: 3, mode: "live", prefixOwned: true, deactivated: false }), "Green");
  assert.equal(productVerdict({ level: 3, mode: "live", prefixOwned: true, deactivated: true }), "Red");
  assert.equal(productVerdict({ level: 0, mode: "live", prefixOwned: false, deactivated: true }), "Red");
  // And through the relayer: a test batch from an Unverified
  // maker is Amber, and a Live batch is refused outright, so no
  // response from the relayer ever carries a Green for it.
  const { relayer } = makeRelayer();
  const { wallet } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "nevergreen@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const testBatch = await authed(relayer, "/register-batch", batchBody("nevergreen@sunrisebee.example", { mode: "test" }), wallet, "nevergreen@sunrisebee.example");
  assert.equal(testBatch.json.verdict, "Amber");
  assert.equal(testBatch.json.testOnly, true);
  assert.equal(testBatch.json.makerLevel, 0);
  const live = await authed(relayer, "/register-batch", batchBody("nevergreen@sunrisebee.example"), wallet, "nevergreen@sunrisebee.example");
  assert.equal(live.status, 403);
  assert.equal(live.json.error, "maker-not-verified");
});

// v0.8: CORS.

test("CORS: the handler rejects a disallowed origin and allows the site and localhost", async () => {
  const { relayer } = makeRelayer();
  const evil = "https://evil.example";
  const site = "https://alo-elihs.github.io";
  const local = "http://localhost:8787";
  const denied = await call(relayer, "GET", "/health", null, evil);
  assert.equal(denied.status, 403);
  assert.equal(denied.json.error, "origin-not-allowed");
  const deniedPost = await call(relayer, "POST", "/register-maker", {
    name: "X", email: "x@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  }, evil);
  assert.equal(deniedPost.status, 403);
  assert.equal(deniedPost.json.error, "origin-not-allowed");
  const fromSite = await call(relayer, "GET", "/health", null, site);
  assert.equal(fromSite.status, 200);
  const fromLocal = await call(relayer, "GET", "/health", null, local);
  assert.equal(fromLocal.status, 200);
  const noOrigin = await call(relayer, "GET", "/health", null);
  assert.equal(noOrigin.status, 200, "a request with no Origin header is not a browser request");
  // The header helper only echoes an allowed origin, never star.
  assert.equal(corsHeadersFor(evil), null);
  assert.equal(corsHeadersFor(site)["Access-Control-Allow-Origin"], site);
  assert.equal(corsHeadersFor(local)["Access-Control-Allow-Origin"], local);
  assert.equal(corsHeadersFor(null), null);
  assert.equal(isOriginAllowed(evil), false);
  assert.equal(isOriginAllowed(site), true);
  assert.equal(isOriginAllowed(null), true);
});

test("CORS over real HTTP: the Node server rejects an evil origin and echoes an allowed one", async () => {
  const { chain } = makeRelayer();
  const storeFile = join(tmpdir(), `trueorigin-relayer-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
  const server = await startRelayerServer({
    env: {
      RELAYER_PORT: "0",
      RELAYER_DATA_FILE: storeFile,
      RELAYER_APPROVED_DOMAINS: "sunrisebee.example",
      RELAYER_ALLOWED_ORIGINS: "https://alo-elihs.github.io,http://localhost:8787",
    },
    chain,
    store: createStore(),
  });
  const port = server.address().port;
  try {
    const evil = await fetch(`http://127.0.0.1:${port}/health`, { headers: { Origin: "https://evil.example" } });
    assert.equal(evil.status, 403);
    assert.equal(evil.headers.get("access-control-allow-origin"), null);
    const evilPreflight = await fetch(`http://127.0.0.1:${port}/health`, { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
    assert.equal(evilPreflight.status, 403);
    const good = await fetch(`http://127.0.0.1:${port}/health`, { headers: { Origin: "https://alo-elihs.github.io" } });
    assert.equal(good.status, 200);
    assert.equal(good.headers.get("access-control-allow-origin"), "https://alo-elihs.github.io");
    const goodPreflight = await fetch(`http://127.0.0.1:${port}/health`, { method: "OPTIONS", headers: { Origin: "https://alo-elihs.github.io" } });
    assert.equal(goodPreflight.status, 204);
    assert.equal(goodPreflight.headers.get("access-control-allow-origin"), "https://alo-elihs.github.io");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await unlink(storeFile).catch(() => {});
  }
});

// v0.8: encrypted store and offline backup.

test("encrypted store: roundtrip works, a wrong key fails, tampering fails", async () => {
  const { relayer } = makeRelayer();
  await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "store@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const plaintext = serializeStore(relayer.store);
  assert.equal(isEncryptedStoreText(plaintext), false);
  const key = generateStoreKeyHex();
  assert.equal(key.length, 64);
  const encrypted = await encryptStoreText(plaintext, key);
  assert.equal(isEncryptedStoreText(encrypted), true);
  assert.equal(encrypted.includes("privateKey"), false, "no private key leaks into the ciphertext JSON");
  const decrypted = await decryptStoreText(encrypted, key);
  assert.equal(decrypted, plaintext);
  const restored = deserializeStore(decrypted);
  assert.equal(restored.producers.has("store@sunrisebee.example"), true);
  assert.equal(restored.producers.get("store@sunrisebee.example").address, relayer.store.producers.get("store@sunrisebee.example").address);
  await assert.rejects(decryptStoreText(encrypted, generateStoreKeyHex()), /decryption failed/i);
  const tampered = JSON.parse(encrypted);
  tampered.data = tampered.data.slice(0, -4) + "AAAA";
  await assert.rejects(decryptStoreText(JSON.stringify(tampered), key), /decryption failed/i);
  await assert.rejects(decryptStoreText(plaintext, key), /not an encrypted/i);
});

test("offline backup: export imports to the same store, and only with the right key", async () => {
  const { relayer } = makeRelayer();
  await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "backup@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  const plaintext = serializeStore(relayer.store);
  const key = generateStoreKeyHex();
  const backup = await exportBackup(plaintext, key);
  assert.equal(backup.format, "trueorigin-relayer-backup");
  assert.equal(backup.version, 1);
  assert.equal(backup.producerCount, 1);
  assert.equal(JSON.stringify(backup).includes("privateKey"), false);
  const imported = await importBackup(JSON.stringify(backup), key);
  assert.equal(imported, plaintext);
  await assert.rejects(importBackup(JSON.stringify(backup), generateStoreKeyHex()), /decryption failed/i);
  await assert.rejects(importBackup(JSON.stringify({ format: "nope" }), key), /Not a trueorigin-relayer-backup/i);
});

// v0.8: persistent rate limits and daily spend cap.

test("rate limits persist across a store reload, not just in memory", async () => {
  const { chain, relayer } = makeRelayer();
  const { wallet, makerAddress } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "persist@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  // Three test batches are allowed per email per hour.
  for (let i = 0; i < 3; i++) {
    const res = await authed(relayer, "/register-batch", batchBody("persist@sunrisebee.example", { mode: "test" }), wallet, "persist@sunrisebee.example");
    assert.equal(res.status, 200, JSON.stringify(res.json));
  }
  const fourth = await authed(relayer, "/register-batch", batchBody("persist@sunrisebee.example", { mode: "test" }), wallet, "persist@sunrisebee.example");
  assert.equal(fourth.status, 429);
  assert.equal(fourth.json.error, "rate-limited");
  assert.equal(chain.state.batchCalls.length, 3);
  // Reload the store, as a restart or a Worker cold start
  // would: serialize to KV or disk, then deserialize. The
  // limit must still trip, because the hits live in the store.
  const reloadedStore = deserializeStore(serializeStore(relayer.store));
  const chain2 = createMockChain();
  // The reloaded relayer reads the chain fresh, so the mock
  // chain needs the same maker registered, exactly as the real
  // chain would still hold it after a relayer restart.
  chain2.state.makers.set(makerAddress, { level: 0, deactivated: false, name: "Sunrise Bee Farm" });
  const relayer2 = createRelayer({ chain: chain2, store: reloadedStore, approvedDomains: APPROVED });
  const afterReload = await authed(relayer2, "/register-batch", batchBody("persist@sunrisebee.example", { mode: "test" }), wallet, "persist@sunrisebee.example");
  assert.equal(afterReload.status, 429);
  assert.equal(afterReload.json.error, "rate-limited");
  assert.equal(chain2.state.batchCalls.length, 0, "no batch was registered after the reload");
});

test("daily spend cap rejects a new batch, warns past 80 percent, and health reports spend", async () => {
  const { chain, relayer } = makeRelayer({ dailySpendCapPol: "0.3" });
  const { wallet } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "cap@sunrisebee.example", domain: "sunrisebee.example", companyPrefix: "SUNR",
  });
  // Maker creation 0.05 plus one batch 0.2 is 0.25 of 0.3, past 80 percent.
  const first = await authed(relayer, "/register-batch", batchBody("cap@sunrisebee.example", { mode: "test" }), wallet, "cap@sunrisebee.example");
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.match(first.json.spendWarning || "", /0\.25 of its 0\.3 POL daily cap/);
  const health = await call(relayer, "GET", "/health", null);
  assert.equal(health.json.spendTodayPol, "0.25");
  assert.equal(health.json.dailySpendCapPol, "0.3");
  assert.equal(health.json.dailySpendRemainingPol, "0.05");
  // A second batch needs 0.2 more, which breaks the cap.
  const second = await authed(relayer, "/register-batch", batchBody("cap@sunrisebee.example", { mode: "test" }), wallet, "cap@sunrisebee.example");
  assert.equal(second.status, 429);
  assert.equal(second.json.error, "daily-spend-cap");
  assert.match(second.json.detail, /Daily spend cap hit/);
  assert.equal(chain.state.batchCalls.length, 1, "the capped batch was never registered");
  assert.equal(chain.state.fundCalls.length, 2, "the capped batch was never funded");
});

// ------------------------------------------------------- v0.8-verify:
// automatic checks, review queue, lab registry, free ID path.
// No network: every lookup is injected through checksOverrides.

import { generateFallbackGtin } from "../verification/checks.mjs";

const OPERATOR_KEY = "test-operator-key";

async function setupLiveMaker(relayer, chain, { name, email, domain, companyPrefix, gs1Prefix, businessReg, country }) {
  const wallet = ethers.Wallet.createRandom();
  const authSignature = await wallet.signMessage(authBindMessage(email.toLowerCase(), wallet.address));
  const body = { name, email, domain, companyPrefix, authAddress: wallet.address, authSignature };
  if (gs1Prefix) body.gs1Prefix = gs1Prefix;
  if (businessReg) body.businessReg = businessReg;
  if (country) body.country = country;
  const res = await call(relayer, "POST", "/register-maker", body);
  assert.equal(res.status, 200, JSON.stringify(res.json));
  const makerAddress = res.json.makerAddress;
  chain.setLevel(makerAddress, 2);
  const claimBody = { email, companyPrefix };
  if (gs1Prefix) claimBody.gs1Prefix = gs1Prefix;
  const claimed = await authed(relayer, "/claim-prefix", claimBody, wallet, email);
  assert.equal(claimed.status, 200, JSON.stringify(claimed.json));
  return { wallet, makerAddress, claimed };
}

const PASS_OVERRIDES = {
  gs1Lookup: async () => ({ found: true, companyName: "Sunrise Bee Farm" }),
  registryLookup: async () => ({ company_number: "12345678", company_name: "Sunrise Bee Farm Ltd", company_status: "active" }),
  txtRecords: ['"trueorigin-verify=TO-TESTTOKEN"'],
};

test("v0.8-verify: a Live batch runs the automatic checks and returns the verification result", async () => {
  const { relayer, chain } = makeRelayer({ checksOverrides: PASS_OVERRIDES });
  const { wallet } = await setupLiveMaker(relayer, chain, {
    name: "Sunrise Bee Farm", email: "checks@sunrisebee.example", domain: "sunrisebee.example",
    companyPrefix: "SUNR", gs1Prefix: "9506000", businessReg: "12345678", country: "GB",
  });
  const live = await authed(relayer, "/register-batch", batchBody("checks@sunrisebee.example", { domainToken: "TO-TESTTOKEN" }), wallet, "checks@sunrisebee.example");
  assert.equal(live.status, 200, JSON.stringify(live.json));
  assert.equal(live.json.verdict, "Green");
  assert.equal(live.json.verification.verificationPath, "gs1");
  assert.equal(live.json.verification.recommendation, "Verified");
  assert.equal(live.json.verification.humanReviewRequired, true, "trademark is manual, so a human still looks");
  assert.deepEqual(live.json.verification.checks.map((c) => c.result), ["pass", "pass", "pass", "manual"]);
  assert.equal(chain.state.batchCalls.length, 1);
});

test("v0.8-verify: a Live batch is rejected when an automatic check fails, and the failure is recorded in the review queue", async () => {
  const overrides = {
    ...PASS_OVERRIDES,
    registryLookup: async () => ({ company_number: "12345678", company_name: "Sunrise Bee Farm Ltd", company_status: "dissolved" }),
  };
  const { relayer, chain } = makeRelayer({ checksOverrides: overrides, operatorKey: OPERATOR_KEY });
  const { wallet } = await setupLiveMaker(relayer, chain, {
    name: "Sunrise Bee Farm", email: "dissolved@sunrisebee.example", domain: "sunrisebee.example",
    companyPrefix: "SUNR", gs1Prefix: "9506000", businessReg: "12345678", country: "GB",
  });
  const live = await authed(relayer, "/register-batch", batchBody("dissolved@sunrisebee.example", { domainToken: "TO-TESTTOKEN" }), wallet, "dissolved@sunrisebee.example");
  assert.equal(live.status, 403);
  assert.equal(live.json.error, "verification-check-failed");
  assert.match(live.json.detail, /dissolved/);
  assert.equal(chain.state.batchCalls.length, 0, "a failed check must not register a batch");
  const queue = await call(relayer, "POST", "/review-queue", { operatorKey: OPERATOR_KEY });
  assert.equal(queue.status, 200, JSON.stringify(queue.json));
  assert.equal(queue.json.open, 1);
  assert.equal(queue.json.entries[0].type, "verification-failed");
  assert.equal(queue.json.entries[0].recommendation, "Unverified");
  assert.equal(queue.json.entries[0].status, "open");
});

test("v0.8-verify: a Live batch with manual checks is allowed for a Verified maker, and the manual checks are recorded in the review queue", async () => {
  const { relayer, chain } = makeRelayer({ operatorKey: OPERATOR_KEY });
  const { wallet } = await setupLiveMaker(relayer, chain, {
    name: "Sunrise Bee Farm", email: "manual@sunrisebee.example", domain: "sunrisebee.example",
    companyPrefix: "SUNR", gs1Prefix: "9506000", businessReg: "12345678", country: "GB",
  });
  const live = await authed(relayer, "/register-batch", batchBody("manual@sunrisebee.example"), wallet, "manual@sunrisebee.example");
  assert.equal(live.status, 200, JSON.stringify(live.json));
  assert.equal(live.json.verdict, "Green");
  assert.equal(live.json.verification.humanReviewRequired, true);
  assert.ok(live.json.verification.checks.every((c) => c.result === "manual"), "no lookup was injected, so every check is manual");
  const queue = await call(relayer, "POST", "/review-queue", { operatorKey: OPERATOR_KEY });
  assert.equal(queue.json.open, 1);
  assert.equal(queue.json.entries[0].type, "verification-manual");
});

test("v0.8-verify: the review queue is operator only, and a decision is recorded with the on chain next step", async () => {
  const { relayer } = makeRelayer({ operatorKey: OPERATOR_KEY });
  const noKey = await call(relayer, "POST", "/review-queue", {});
  assert.equal(noKey.status, 401);
  assert.equal(noKey.json.error, "operator-auth-failed");
  const { relayer: openRelayer } = makeRelayer();
  const unconfigured = await call(openRelayer, "POST", "/review-queue", { operatorKey: "anything" });
  assert.equal(unconfigured.status, 503);
  assert.equal(unconfigured.json.error, "operator-key-not-configured");
  // Seed one entry through a failed check, then decide it.
  const overrides = {
    ...PASS_OVERRIDES,
    registryLookup: async () => ({ company_number: "12345678", company_name: "Sunrise Bee Farm Ltd", company_status: "dissolved" }),
  };
  const seeded = makeRelayer({ checksOverrides: overrides, operatorKey: OPERATOR_KEY });
  const { wallet } = await setupLiveMaker(seeded.relayer, seeded.chain, {
    name: "Sunrise Bee Farm", email: "queue@sunrisebee.example", domain: "sunrisebee.example",
    companyPrefix: "SUNR", gs1Prefix: "9506000", businessReg: "12345678", country: "GB",
  });
  await authed(seeded.relayer, "/register-batch", batchBody("queue@sunrisebee.example", { domainToken: "TO-TESTTOKEN" }), wallet, "queue@sunrisebee.example");
  const queue = await call(seeded.relayer, "POST", "/review-queue", { operatorKey: OPERATOR_KEY });
  const id = queue.json.entries[0].id;
  const badDecision = await call(seeded.relayer, "POST", "/review-decision", { operatorKey: OPERATOR_KEY, id, decision: "maybe", note: "x" });
  assert.equal(badDecision.status, 400);
  const decided = await call(seeded.relayer, "POST", "/review-decision", { operatorKey: OPERATOR_KEY, id, decision: "reject", note: "Companies House lists this company as dissolved." });
  assert.equal(decided.status, 200, JSON.stringify(decided.json));
  assert.equal(decided.json.entry.status, "rejected");
  assert.equal(decided.json.entry.decision, "reject");
  assert.match(decided.json.nextStep, /unverifyMaker|deactivateMaker/);
  const after = await call(seeded.relayer, "POST", "/review-queue", { operatorKey: OPERATOR_KEY });
  assert.equal(after.json.open, 0);
});

test("v0.8-verify: a deactivated maker is recorded in the review queue and can be reinstated by decision", async () => {
  const { relayer, chain } = makeRelayer({ operatorKey: OPERATOR_KEY });
  const { wallet, makerAddress } = await setupLiveMaker(relayer, chain, {
    name: "Sunrise Bee Farm", email: "deactivated@sunrisebee.example", domain: "sunrisebee.example",
    companyPrefix: "SUNR", gs1Prefix: "9506000", businessReg: "12345678", country: "GB",
  });
  chain.state.makers.get(makerAddress).deactivated = true;
  const live = await authed(relayer, "/register-batch", batchBody("deactivated@sunrisebee.example"), wallet, "deactivated@sunrisebee.example");
  assert.equal(live.status, 403);
  assert.equal(live.json.error, "maker-deactivated");
  const queue = await call(relayer, "POST", "/review-queue", { operatorKey: OPERATOR_KEY });
  assert.equal(queue.json.open, 1);
  assert.equal(queue.json.entries[0].type, "maker-deactivated");
  const decided = await call(relayer, "POST", "/review-decision", { operatorKey: OPERATOR_KEY, id: queue.json.entries[0].id, decision: "reinstate", note: "Appeal upheld with new evidence." });
  assert.equal(decided.status, 200);
  assert.equal(decided.json.entry.status, "reinstated");
  assert.match(decided.json.nextStep, /reactivateMaker/);
  assert.match(decided.json.nextStep, /verifyMaker/);
});

test("v0.8-verify: a bad lab attestation rejects a Live batch, and a good one passes", async () => {
  const { relayer, chain } = makeRelayer({ checksOverrides: PASS_OVERRIDES, operatorKey: OPERATOR_KEY });
  const { wallet, makerAddress } = await setupLiveMaker(relayer, chain, {
    name: "Sunrise Bee Farm", email: "lab@sunrisebee.example", domain: "sunrisebee.example",
    companyPrefix: "SUNR", gs1Prefix: "9506000", businessReg: "12345678", country: "GB",
  });
  const bad = await authed(relayer, "/register-batch", batchBody("lab@sunrisebee.example", { domainToken: "TO-TESTTOKEN", labId: "lab-unknown", labSignature: "0x" + "00".repeat(65) }), wallet, "lab@sunrisebee.example");
  assert.equal(bad.status, 403);
  assert.equal(bad.json.error, "lab-attestation-invalid");
  assert.equal(chain.state.batchCalls.length, 0);
  // Register a real lab, operator only, then sign with its key.
  const labWallet = ethers.Wallet.createRandom();
  const added = await call(relayer, "POST", "/register-lab", {
    operatorKey: OPERATOR_KEY,
    id: "lab-sunrise",
    name: "Sunrise Testing Laboratory",
    country: "NG",
    accreditationBody: "ISO/IEC 17025",
    accreditationNumber: "LAB-001",
    publicKey: labWallet.address,
  });
  assert.equal(added.status, 200, JSON.stringify(added.json));
  const signature = await labWallet.signMessage(attestationMessage({ makerAddress, labId: "lab-sunrise" }));
  const good = await authed(relayer, "/register-batch", batchBody("lab@sunrisebee.example", { domainToken: "TO-TESTTOKEN", labId: "lab-sunrise", labSignature: signature }), wallet, "lab@sunrisebee.example");
  assert.equal(good.status, 200, JSON.stringify(good.json));
  assert.equal(good.json.verification.labAttestation.verified, true);
  assert.equal(good.json.verification.labAttestation.labName, "Sunrise Testing Laboratory");
  // A signature for a different maker does not verify.
  const otherMaker = ethers.Wallet.createRandom().address;
  const wrongMaker = await labWallet.signMessage(attestationMessage({ makerAddress: otherMaker, labId: "lab-sunrise" }));
  const wrong = await authed(relayer, "/register-batch", batchBody("lab@sunrisebee.example", { domainToken: "TO-TESTTOKEN", labId: "lab-sunrise", labSignature: wrongMaker }), wallet, "lab@sunrisebee.example");
  assert.equal(wrong.status, 403);
  assert.equal(wrong.json.error, "lab-attestation-invalid");
});

test("v0.8-verify: a producer without GS1 uses the free TrueOrigin ID path on a Live batch", async () => {
  const { relayer, chain } = makeRelayer({ operatorKey: OPERATOR_KEY });
  const fallbackGtin = generateFallbackGtin({ companyName: "Sunrise Bee Farm", businessNumber: "RC123456", country: "NG" });
  assert.ok(fallbackGtin.startsWith("02"), "fallback GTIN is in the GS1 02 restricted range");
  const { wallet, claimed } = await setupLiveMaker(relayer, chain, {
    name: "Sunrise Bee Farm", email: "free@sunrisebee.example", domain: "sunrisebee.example",
    companyPrefix: "SUNR", businessReg: "RC123456", country: "NG",
  });
  assert.equal(claimed.json.verificationPath, "trueorigin-free-id");
  assert.equal(claimed.json.fallbackGtin, fallbackGtin);
  const live = await authed(relayer, "/register-batch", batchBody("free@sunrisebee.example", { gtin: fallbackGtin }), wallet, "free@sunrisebee.example");
  assert.equal(live.status, 200, JSON.stringify(live.json));
  assert.equal(live.json.verdict, "Green");
  assert.equal(live.json.verification.verificationPath, "trueorigin-free-id");
  assert.equal(live.json.verification.fallbackGtin, fallbackGtin);
  assert.equal(live.json.verification.checks[0].check, "fallback");
  assert.equal(live.json.verification.checks[0].result, "pass");
});

// ------------------------------------------------------- v0.8.1:
// automatic domain approval. No manual allowlist gate: an
// empty RELAYER_APPROVED_DOMAINS refuses nothing. A domain is
// approved automatically when its maker is Verified or
// Certified on chain, the domain matches the maker profile
// domain on chain, and the automatic checks do not fail.

test("v0.8.1: health reports approvedDomains as automatic, not 0", async () => {
  const { relayer } = makeRelayer({ approvedDomains: [] });
  const res = await call(relayer, "GET", "/health", null);
  assert.equal(res.status, 200);
  assert.equal(res.json.approvedDomains, "automatic");
  assert.equal(res.json.approvedDomainsMode, "automatic");
  assert.match(res.json.domainApproval, /Verified or Certified/);
  assert.equal(res.json.dailySpendCapPol, "1.0");
});

test("v0.8.1: isDomainAutoApproved needs Verified, a matching profile domain, and no failed check", async () => {
  assert.equal(isDomainAutoApproved({ level: 2, profileDomain: "sunrisebee.example", emailDomain: "sunrisebee.example", checksFailed: false }), true);
  assert.equal(isDomainAutoApproved({ level: 3, profileDomain: "sunrisebee.example", emailDomain: "sunrisebee.example", checksFailed: false }), true);
  assert.equal(isDomainAutoApproved({ level: 0, profileDomain: "sunrisebee.example", emailDomain: "sunrisebee.example", checksFailed: false }), false, "Unverified is never auto approved");
  assert.equal(isDomainAutoApproved({ level: 1, profileDomain: "sunrisebee.example", emailDomain: "sunrisebee.example", checksFailed: false }), false, "Pending is never auto approved");
  assert.equal(isDomainAutoApproved({ level: 2, profileDomain: "other.example", emailDomain: "sunrisebee.example", checksFailed: false }), false, "a domain that does not match the maker profile is refused");
  assert.equal(isDomainAutoApproved({ level: 2, profileDomain: "sunrisebee.example", emailDomain: "sunrisebee.example", checksFailed: true }), false, "a failed automatic check never auto approves");
});

test("v0.8.1: a Verified maker on a brand new domain gets a Live batch with an empty allowlist", async () => {
  const { relayer, chain } = makeRelayer({ approvedDomains: [], checksOverrides: PASS_OVERRIDES });
  const { wallet } = await setupLiveMaker(relayer, chain, {
    name: "Sunrise Bee Farm", email: "hello@brandnew.example", domain: "brandnew.example",
    companyPrefix: "NEWF", gs1Prefix: "9506000", businessReg: "12345678", country: "GB",
  });
  // setupLiveMaker claims the prefix and sets level 2, with
  // no allowlist anywhere. The Live batch must go through.
  const live = await authed(relayer, "/register-batch", batchBody("hello@brandnew.example", { companyPrefix: "NEWF", productPrefix: "HONE", domainToken: "TO-TESTTOKEN" }), wallet, "hello@brandnew.example");
  assert.equal(live.status, 200, JSON.stringify(live.json));
  assert.equal(live.json.mode, "live");
  assert.equal(live.json.verdict, "Green");
  assert.equal(chain.state.batchCalls.length, 1);
});

test("v0.8.1: a Pending maker on a new domain is still refused Live with an empty allowlist", async () => {
  const { relayer, chain } = makeRelayer({ approvedDomains: [] });
  const { wallet, makerAddress } = await registerBoundMaker(relayer, {
    name: "Sunrise Bee Farm", email: "pending@brandnew.example", domain: "brandnew.example", companyPrefix: "SUNR",
  });
  // Submit verification evidence, so the maker is Pending,
  // level 1, with a profile domain on chain.
  const evidenceHash = "0x" + "ab".repeat(32);
  const submitted = await authed(relayer, "/submit-verification", {
    email: "pending@brandnew.example",
    evidenceHash,
    legalName: "Sunrise Bee Farm Ltd",
    businessReg: "RC123456",
    gs1Prefix: "9506000",
    domain: "brandnew.example",
  }, wallet, "pending@brandnew.example");
  assert.equal(submitted.status, 200, JSON.stringify(submitted.json));
  assert.equal(chain.state.makers.get(makerAddress).level, 1);
  const live = await authed(relayer, "/register-batch", batchBody("pending@brandnew.example"), wallet, "pending@brandnew.example");
  assert.equal(live.status, 403);
  assert.equal(live.json.error, "maker-not-verified");
  assert.equal(chain.state.batchCalls.length, 0);
});

test("v0.8.1: a Verified maker whose on chain profile domain does not match is refused Live", async () => {
  const { relayer, chain } = makeRelayer({ approvedDomains: [], checksOverrides: PASS_OVERRIDES });
  const { wallet, makerAddress } = await setupLiveMaker(relayer, chain, {
    name: "Sunrise Bee Farm", email: "hello@sunrisebee.example", domain: "sunrisebee.example",
    companyPrefix: "SUNR", gs1Prefix: "9506000", businessReg: "12345678", country: "GB",
  });
  // Change the on chain maker profile domain after
  // verification, as a maker verified outside the relayer
  // could have, so the profile domain is other.example while
  // the relayer maker and the email are sunrisebee.example.
  // The mock chain stores the profile from submit-verification,
  // so set it directly here, exactly as setLevel and
  // resolveDispute are used as test helpers elsewhere.
  chain.state.makers.get(makerAddress).profile = {
    companyPrefix: "SUNR", domain: "other.example", gs1Prefix: "9506000", businessReg: "12345678",
  };
  const live = await authed(relayer, "/register-batch", batchBody("hello@sunrisebee.example", { domainToken: "TO-TESTTOKEN" }), wallet, "hello@sunrisebee.example");
  assert.equal(live.status, 403);
  assert.equal(live.json.error, "domain-mismatch");
  assert.equal(chain.state.batchCalls.length, 0, "a mismatched domain must not register a batch");
});

test("v0.8.1: a failed automatic check does not auto approve a Verified maker", async () => {
  const overrides = {
    ...PASS_OVERRIDES,
    registryLookup: async () => ({ company_number: "12345678", company_name: "Sunrise Bee Farm Ltd", company_status: "dissolved" }),
  };
  const { relayer, chain } = makeRelayer({ approvedDomains: [], checksOverrides: overrides });
  const { wallet } = await setupLiveMaker(relayer, chain, {
    name: "Sunrise Bee Farm", email: "dissolved2@sunrisebee.example", domain: "sunrisebee.example",
    companyPrefix: "SUNR", gs1Prefix: "9506000", businessReg: "12345678", country: "GB",
  });
  const live = await authed(relayer, "/register-batch", batchBody("dissolved2@sunrisebee.example", { domainToken: "TO-TESTTOKEN" }), wallet, "dissolved2@sunrisebee.example");
  assert.equal(live.status, 403);
  assert.equal(live.json.error, "verification-check-failed");
  assert.equal(chain.state.batchCalls.length, 0);
});

test("v0.9: free publish-record stores a public record, no key, and serves it back, not IPFS", async () => {
  const { relayer } = makeRelayer({ approvedDomains: [] });
  const hash = "0x" + "c".repeat(64);
  const record = { gtin: HONEY_GTIN, serial: "HON2026A001", product: "Wildflower Honey 500g", maker: "Sunrise Bee Farm", batch: "HON2026A" };
  const published = await call(relayer, "POST", "/publish-record", { record, hash });
  assert.equal(published.status, 200, JSON.stringify(published.json));
  assert.equal(published.json.storage, "relayer");
  assert.match(published.json.note, /NOT on IPFS/);
  assert.equal(published.json.hash, hash);
  const fetched = await call(relayer, "GET", "/record/" + hash, null);
  assert.equal(fetched.status, 200, JSON.stringify(fetched.json));
  assert.deepEqual(fetched.json.record, record);
  assert.equal(fetched.json.storage, "relayer");
  const missing = await call(relayer, "GET", "/record/0x" + "d".repeat(64), null);
  assert.equal(missing.status, 404);
});

test("v0.9: publish-record refuses concealed codes and a record over 100 KB", async () => {
  const { relayer } = makeRelayer({ approvedDomains: [] });
  const withCodes = await call(relayer, "POST", "/publish-record", { record: { gtin: HONEY_GTIN, concealedCodes: [{ serial: "HON2026A001", concealedCode: "A1B2C3D4" }] }, hash: "0x" + "e".repeat(64) });
  assert.equal(withCodes.status, 400);
  assert.equal(withCodes.json.error, "invalid-record");
  const big = await call(relayer, "POST", "/publish-record", { record: { gtin: HONEY_GTIN, filler: "x".repeat(101 * 1024) }, hash: "0x" + "f".repeat(64) });
  assert.equal(big.status, 400);
  assert.equal(big.json.error, "record-too-large");
});

test("v0.9: register-batch rejects every new pack type list error, and accepts a new pack type", async () => {
  const { relayer, chain } = makeRelayer({ approvedDomains: [], checksOverrides: PASS_OVERRIDES });
  const { wallet } = await setupLiveMaker(relayer, chain, {
    name: "Sunrise Bee Farm", email: "packs@sunrisebee.example", domain: "sunrisebee.example",
    companyPrefix: "SUNR", gs1Prefix: "9506000", businessReg: "12345678", country: "GB",
  });
  const bad = await authed(relayer, "/register-batch", batchBody("packs@sunrisebee.example", { packType: "crate", domainToken: "TO-TESTTOKEN" }), wallet, "packs@sunrisebee.example");
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error, "invalid-pack-type");
  assert.match(bad.json.detail, /sachet/);
  assert.match(bad.json.detail, /loose_bulk/);
  const good = await authed(relayer, "/register-batch", batchBody("packs@sunrisebee.example", { packType: "sachet", domainToken: "TO-TESTTOKEN" }), wallet, "packs@sunrisebee.example");
  assert.equal(good.status, 200, JSON.stringify(good.json));
  assert.equal(good.json.packType, "sachet");
});

test("v0.9.3: /resolve-serial returns the GTIN for a batch this relayer registered, and 404 for an unknown serial", async () => {
  const { relayer, chain } = makeRelayer({ approvedDomains: [], checksOverrides: PASS_OVERRIDES });
  const { wallet } = await setupLiveMaker(relayer, chain, {
    name: "Sunrise Bee Farm", email: "resolve@sunrisebee.example", domain: "sunrisebee.example",
    companyPrefix: "SUNR", gs1Prefix: "9506000", businessReg: "12345678", country: "GB",
  });
  const batch = await authed(relayer, "/register-batch", batchBody("resolve@sunrisebee.example", { mode: "test", domainToken: "TO-TESTTOKEN" }), wallet, "resolve@sunrisebee.example");
  assert.equal(batch.status, 200, JSON.stringify(batch.json));
  const serial = batch.json.serials[0];
  const found = await call(relayer, "POST", "/resolve-serial", { serial });
  assert.equal(found.status, 200, JSON.stringify(found.json));
  assert.equal(found.json.gtin, HONEY_GTIN);
  assert.equal(found.json.serial, serial);
  const unknown = await call(relayer, "POST", "/resolve-serial", { serial: "ZZZZZZZZZZZZZZZZZZZZZZZZ" });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.json.error, "serial-not-found");
  const bad = await call(relayer, "POST", "/resolve-serial", { serial: "bad!" });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error, "invalid-serial");
});

test("v0.9.3: serial to GTIN mapping survives a store roundtrip", async () => {
  const { relayer } = makeRelayer({ approvedDomains: [] });
  relayer.store.serialGtins.set("TSTEHONEPVB06A96IBR31JMN", HONEY_GTIN);
  const reloaded = deserializeStore(serializeStore(relayer.store));
  assert.equal(reloaded.serialGtins.get("TSTEHONEPVB06A96IBR31JMN"), HONEY_GTIN);
  const relayer2 = createRelayer({ chain: createMockChain(), store: reloaded, approvedDomains: [] });
  const found = await call(relayer2, "POST", "/resolve-serial", { serial: "TSTEHONEPVB06A96IBR31JMN" });
  assert.equal(found.status, 200);
  assert.equal(found.json.gtin, HONEY_GTIN);
});
