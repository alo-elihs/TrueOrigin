// Bare serial scan, v0.9.3. A shopper who taps a bare serial,
// or types one, must still get a real chain verdict in Live
// mode, not a red Chain could not be reached when the chain
// was never queried. Run: node --test test/scan-bare-serial.mjs
// No network for the mock tests. The live test at the end reads
// the live Amoy contract, like test/chain-scan.mjs does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import { ethers } from "ethers";

globalThis.ethers = ethers;
globalThis.localStorage = {
  _store: {},
  getItem(k) { return this._store[k] ?? null; },
  setItem(k, v) { this._store[k] = String(v); },
  removeItem(k) { delete this._store[k]; },
};

for (const file of ["core/identity.js", "core/ledger.js", "verify.js"]) {
  runInThisContext(readFileSync(new URL("../" + file, import.meta.url), "utf8"), {
    filename: file,
  });
}

const Verify = globalThis.TrueOriginVerify;
const Identity = globalThis.TrueOriginIdentity;
const GTIN = "09506000134352";
const MAKER = "0x359AB59569B50AA28346D5404CeeAfDF4B626c87";
const KNOWN_SERIAL = "TSTEHONEPVB06A96IBR31JMN";
const NOW = Date.parse("2026-12-08T13:00:00Z");
const DAY = 86400;

function mockConnection(overrides = {}) {
  const calls = [];
  const expiry = overrides.expiry ?? Math.floor(NOW / 1000) + 400 * DAY;
  const contract = {
    isSerialUsed: async () => { calls.push("isSerialUsed"); return [true, 1n, false]; },
    getProduct: async () => {
      calls.push("getProduct");
      return {
        gtin: GTIN, serial: KNOWN_SERIAL, serialHash: ethers.ZeroHash, productHash: ethers.ZeroHash,
        maker: MAKER, batch: "TSTE2026A", expiry: expiry, registeredAt: Math.floor(NOW / 1000) - 10 * DAY,
        deactivated: false, deactivatedReason: "", concealedUsed: false, scanCount: overrides.scanCount ?? 0n,
        signature: "0x", signer: MAKER,
      };
    },
    getEvents: async () => { calls.push("getEvents"); return overrides.events ?? []; },
    verifyProduct: async () => {
      calls.push("verifyProduct");
      return [true, overrides.hashMatches ?? true, MAKER, overrides.signatureOk ?? true, false, false, 0n];
    },
    getMakerVerification: async () => {
      calls.push("getMakerVerification");
      return [overrides.makerLevel ?? 2, ethers.ZeroHash, Math.floor(NOW / 1000), ethers.ZeroHash, false];
    },
    getMakerProfile: async () => {
      calls.push("getMakerProfile");
      return ["TSTE", "test.example", "09506000", "RC123"];
    },
    productVerificationLevel: async () => {
      calls.push("productVerificationLevel");
      return overrides.makerLevel ?? 2;
    },
  };
  return { contract, calls, provider: null, rpc: "mock" };
}

test("bare known serial resolves without a relayer and reaches the chain", async () => {
  Verify.clearChainCache();
  assert.equal(Verify.knownLiveSerials[KNOWN_SERIAL], GTIN);
  const conn = mockConnection();
  const v = await Verify.verdictLive(KNOWN_SERIAL, "", "", { now: NOW, connection: conn, ethersLib: ethers });
  assert.equal(v.source, "live");
  assert.equal(v.gtin, GTIN);
  assert.equal(v.chainAvailable, true);
  // No off chain record in the mock, so no full Green: Amber,
  // Record not available to check, with the chain actually read.
  assert.equal(v.level, "amber");
  assert.match(v.title, /Record not available/);
  assert.ok(conn.calls.includes("isSerialUsed"), "the chain must be queried, not skipped");
});

test("bare serial resolves through the relayer when it is set", async () => {
  Verify.clearChainCache();
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  const conn = mockConnection();
  const v = await Verify.verdictLive(serial, "", "", {
    now: NOW, connection: conn, ethersLib: ethers,
    resolveGtin: async (s) => (s === serial ? GTIN : null),
  });
  assert.equal(v.source, "live");
  assert.equal(v.gtin, GTIN);
  assert.equal(v.chainAvailable, true);
  assert.ok(conn.calls.includes("isSerialUsed"), "the relayer GTIN must lead to a chain lookup");
});

test("bare unknown serial with no GTIN says GTIN missing, never Chain could not be reached", async () => {
  Verify.clearChainCache();
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  const conn = mockConnection();
  const v = await Verify.verdictLive(serial, "", "", { now: NOW, connection: conn, ethersLib: ethers });
  assert.equal(v.source, "live");
  assert.equal(v.level, "red");
  assert.equal(v.title, "GTIN missing");
  assert.match(v.detail, /does not say which product it is/);
  assert.match(v.detail, /chain was not checked/);
  assert.doesNotMatch(v.title + " " + v.detail, /Chain could not be reached/);
  assert.equal(conn.calls.length, 0, "the chain must not be called with no GTIN");
});

test("a full GS1 Digital Link still supplies its GTIN", async () => {
  Verify.clearChainCache();
  const link = "https://id.gs1.org/01/" + GTIN + "/21/" + KNOWN_SERIAL;
  const parsed = Identity.parseDigitalLink(link);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.gtin, GTIN);
  assert.equal(parsed.serial, KNOWN_SERIAL);
  const conn = mockConnection();
  const v = await Verify.verdictLive(parsed.serial, parsed.gtin, "", { now: NOW, connection: conn, ethersLib: ethers });
  assert.equal(v.source, "live");
  assert.equal(v.gtin, GTIN);
  assert.equal(v.level, "amber");
});

test("resolveGtin returns null for an unknown serial with no relayer", async () => {
  const gtin = await Verify.resolveGtin("ZZZZZZZZZZZZZZZZZZZZZZZZ", {});
  assert.equal(gtin, null);
});

test("live: bare known serial on the real Amoy contract is Amber, not Chain could not be reached", async () => {
  const v = await Verify.verdictLive(KNOWN_SERIAL, "", "");
  assert.equal(v.source, "live");
  assert.equal(v.gtin, GTIN);
  assert.notEqual(v.title, "Chain could not be reached");
  // The published serial is test only, maker Unverified, never
  // scanned, so the live verdict is Amber, never Green, never Red.
  assert.equal(v.level, "amber");
  assert.equal(v.title, "Unverified producer");
  assert.equal(v.chainAvailable, true);
  assert.equal(v.chain.batch, "TSTE2026A");
  assert.equal(v.chain.scanCount, 0);
});
