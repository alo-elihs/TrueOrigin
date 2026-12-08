// TrueOrigin v0.8 consumer scan tests. No network, no wallet, no gas.
// Run: node --test test/scan-v08.mjs
// Covers expiry, hash required for Green, concealed code with no
// hash, parallel RPC with a mock contract, the jsQR fallback with a
// fixture QR, IPFS publish and fetch by CID with a stub fetch,
// all or nothing batch validation, encrypted concealed export,
// scan anomaly flags, the authorised seller registry, French
// verdicts, and the offline state.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import { ethers } from "ethers";
import QRCode from "qrcode";
import jsQR from "jsqr";

globalThis.ethers = ethers;
globalThis.localStorage = {
  _store: {},
  getItem(k) { return this._store[k] ?? null; },
  setItem(k, v) { this._store[k] = String(v); },
  removeItem(k) { delete this._store[k]; },
};

for (const file of ["core/identity.js", "core/ledger.js", "verify.js", "core/ipfs.js"]) {
  runInThisContext(readFileSync(new URL("../" + file, import.meta.url), "utf8"), {
    filename: file,
  });
}

const Verify = globalThis.TrueOriginVerify;
const Identity = globalThis.TrueOriginIdentity;
const Ipfs = globalThis.TrueOriginIpfs;
const GTIN = "09506000134352";
const MAKER = "0x359AB59569B50AA28346D5404CeeAfDF4B626c87";
const NOW = Date.parse("2026-12-08T13:00:00Z");
const DAY = 86400;

function mockConnection(overrides = {}) {
  const calls = [];
  const delayMs = overrides.delayMs ?? 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const expiry = overrides.expiry ?? Math.floor(NOW / 1000) + 400 * DAY;
  const contract = {
    isSerialUsed: async () => { calls.push("isSerialUsed"); await sleep(delayMs); return [true, 1n, false]; },
    getProduct: async () => {
      calls.push("getProduct"); await sleep(delayMs);
      return {
        gtin: GTIN, serial: "HON2026A001", serialHash: ethers.ZeroHash, productHash: ethers.ZeroHash,
        maker: MAKER, batch: "HON2026A", expiry: expiry, registeredAt: Math.floor(NOW / 1000) - 10 * DAY,
        deactivated: false, deactivatedReason: "", concealedUsed: false, scanCount: overrides.scanCount ?? 0n,
        signature: "0x", signer: MAKER,
      };
    },
    getEvents: async () => { calls.push("getEvents"); await sleep(delayMs); return overrides.events ?? []; },
    verifyProduct: async () => {
      calls.push("verifyProduct"); await sleep(delayMs);
      return [true, overrides.hashMatches ?? true, MAKER, overrides.signatureOk ?? true, false, false, 0n];
    },
    getMakerVerification: async () => {
      calls.push("getMakerVerification"); await sleep(delayMs);
      return [overrides.makerLevel ?? 2, ethers.ZeroHash, Math.floor(NOW / 1000), ethers.ZeroHash, false];
    },
    getMakerProfile: async () => {
      calls.push("getMakerProfile"); await sleep(delayMs);
      return ["SUNR", "sunrisebee.example", "09506000", "RC123"];
    },
    productVerificationLevel: async () => {
      calls.push("productVerificationLevel"); await sleep(delayMs);
      return overrides.makerLevel ?? 2;
    },
  };
  return { contract, calls, provider: null, rpc: "mock" };
}

test("expiry helper: expired, expiring soon, valid", () => {
  assert.equal(Verify.expiryStatus(Math.floor(NOW / 1000) - DAY, NOW).status, "expired");
  assert.equal(Verify.expiryStatus(Math.floor(NOW / 1000) + 5 * DAY, NOW).status, "expiring-soon");
  assert.equal(Verify.expiryStatus(Math.floor(NOW / 1000) + 30 * DAY, NOW).status, "expiring-soon");
  assert.equal(Verify.expiryStatus(Math.floor(NOW / 1000) + 31 * DAY, NOW).status, "valid");
  assert.equal(Verify.expiryStatus(0, NOW).status, "unknown");
});

test("demo verdict: expired product is Red, never Green", () => {
  const expired = {
    name: "Test Jam 300g", maker: "Sunrise Bee Farm", makerLocation: "Ilorin, Nigeria",
    batch: "TST2026", gtin: GTIN, produced: "1 Jan 2026", expiry: "1 Nov 2026",
    labResult: "Passed.", certificates: [], events: [],
    serials: { TST2026001: { status: "unused", concealedUsed: false, deactivated: false, scans: [] } },
  };
  Verify.demo.products.push(expired);
  try {
    const v = Verify.verdictFor("TST2026001", "", { now: NOW });
    assert.equal(v.level, "red");
    assert.equal(v.title, "Expired");
    assert.equal(v.expiryStatus.status, "expired");
  } finally {
    Verify.demo.products.pop();
  }
});

test("demo verdict: expiring soon caps Green at Amber", () => {
  const soon = {
    name: "Test Jam 300g", maker: "Sunrise Bee Farm", makerLocation: "Ilorin, Nigeria",
    batch: "TST2026", gtin: GTIN, produced: "1 Jan 2026", expiry: "20 Dec 2026",
    labResult: "Passed.", certificates: [], events: [],
    serials: { TST2026002: { status: "unused", concealedUsed: false, deactivated: false, scans: [] } },
  };
  Verify.demo.products.push(soon);
  try {
    const v = Verify.verdictFor("TST2026002", "", { now: NOW });
    assert.equal(v.level, "amber");
    assert.equal(v.title, "Expiring soon");
    assert.equal(v.expiryStatus.status, "expiring-soon");
  } finally {
    Verify.demo.products.pop();
  }
});

test("demo verdict: valid expiry keeps Green on first use", () => {
  const v = Verify.verdictFor("HON2026A001", "", { now: NOW });
  assert.equal(v.level, "green");
  assert.equal(v.expiryStatus.status, "valid");
});

test("chain verdict: expired product is Red even with a clean record", async () => {
  Verify.clearChainCache();
  const conn = mockConnection({ expiry: Math.floor(NOW / 1000) - 2 * DAY });
  const v = await Verify.verdictOnChain("HON2026A001", GTIN, "", { now: NOW, connection: conn, ethersLib: ethers });
  assert.equal(v.source, "chain");
  assert.equal(v.level, "red");
  assert.equal(v.title, "Expired");
  assert.equal(v.expiryStatus.status, "expired");
});

test("chain verdict: expiring soon caps a clean record at Amber", async () => {
  Verify.clearChainCache();
  const conn = mockConnection({ expiry: Math.floor(NOW / 1000) + 10 * DAY });
  const v = await Verify.verdictOnChain("HON2026A001", GTIN, "", { now: NOW, connection: conn, ethersLib: ethers });
  assert.equal(v.level, "amber");
  assert.equal(v.title, "Expiring soon");
  assert.match(v.detail, /expires in 10 days/);
});

test("chain verdict: no off chain record caps a clean record at Amber, never Green", async () => {
  Verify.clearChainCache();
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  const conn = mockConnection({});
  const v = await Verify.verdictOnChain(serial, GTIN, "", { now: NOW, connection: conn, ethersLib: ethers });
  assert.equal(v.source, "chain");
  assert.equal(v.level, "amber");
  assert.equal(v.title, "Record not available to check");
  assert.equal(v.chain.hashChecked, false);
});

test("chain verdict: with the demo record and a matching hash, a clean record is Green", async () => {
  Verify.clearChainCache();
  const conn = mockConnection({});
  const v = await Verify.verdictOnChain("HON2026A001", GTIN, "", { now: NOW, connection: conn, ethersLib: ethers });
  assert.equal(v.level, "green");
  assert.equal(v.title, "Authentic, first use");
  assert.equal(v.chain.hashChecked, true);
  assert.equal(v.chain.hashMatches, true);
});

test("concealed code with no producer hash cannot be verified, never First use", async () => {
  const r = await Verify.checkConcealedCode("HON2026A001", "ABCDEFGH", null, "box");
  assert.equal(r.ok, false);
  assert.equal(r.status, "no-hash");
  assert.equal(r.title, "Cannot verify concealed code");
});

test("concealed code with a matching hash is First use", async () => {
  const hash = await Identity.concealedCodeHash("HON2026A001", "ABCDEFGH");
  const r = await Verify.checkConcealedCode("HON2026A001", "ABCDEFGH", hash, "box");
  assert.equal(r.ok, true);
  assert.equal(r.status, "first-use");
});

test("parallel RPC: 7 view calls in 2 rounds, and the cache reuses them", async () => {
  Verify.clearChainCache();
  const conn = mockConnection({ delayMs: 60 });
  const start = Date.now();
  const v = await Verify.verdictOnChain("HON2026A001", GTIN, "", { now: NOW, connection: conn, ethersLib: ethers });
  const firstMs = Date.now() - start;
  assert.equal(v.level, "green");
  assert.equal(conn.calls.length, 7);
  for (const name of ["isSerialUsed", "getProduct", "getEvents", "verifyProduct", "getMakerVerification", "getMakerProfile", "productVerificationLevel"]) {
    assert.ok(conn.calls.includes(name), `missing call ${name}`);
  }
  // Sequential would be 7 x 60ms = 420ms. Parallel is 3 rounds x 60ms.
  assert.ok(firstMs < 350, `first scan took ${firstMs}ms, expected under 350ms for parallel reads`);
  const before = conn.calls.length;
  const v2 = await Verify.verdictOnChain("HON2026A001", GTIN, "", { now: NOW, connection: conn, ethersLib: ethers });
  assert.equal(v2.level, "green");
  assert.equal(conn.calls.length, before, "second scan of the same serial must reuse the cache, no new RPC calls");
  assert.deepEqual(Verify.chainCacheStats(), { hits: 1, misses: 1 });
  return { firstMs };
});

test("jsQR fallback decodes a fixture QR without BarcodeDetector", () => {
  const text = "https://id.gs1.org/01/09506000134352/21/HON2026A001";
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const quiet = 4;
  const width = size + quiet * 2;
  const data = new Uint8ClampedArray(width * width * 4);
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const mx = x - quiet;
      const my = y - quiet;
      const dark = mx >= 0 && my >= 0 && mx < size && my < size && qr.modules.data[my * size + mx];
      const i = (y * width + x) * 4;
      const v = dark ? 0 : 255;
      data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255;
    }
  }
  const decoded = jsQR(data, width, width);
  assert.ok(decoded, "jsQR should decode the fixture QR");
  assert.equal(decoded.data, text);
});

test("IPFS publish needs a key, and reports the blocker plainly", async () => {
  const r = await Ipfs.publishBirthRecord({ gtin: GTIN, serial: "HON2026A001" }, { fetchImpl: async () => { throw new Error("must not be called without a key"); } });
  assert.equal(r.ok, false);
  assert.equal(r.error, "ipfs-no-key");
});

test("IPFS publish to Pinata returns the CID with a stub fetch", async () => {
  const stubFetch = async (url, opts) => {
    assert.match(url, /pinata/);
    assert.equal(opts.headers.Authorization, "Bearer test-jwt");
    return { ok: true, status: 200, json: async () => ({ IpfsHash: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi" }) };
  };
  const r = await Ipfs.publishBirthRecord({ gtin: GTIN, serial: "HON2026A001" }, { pinataJwt: "test-jwt", fetchImpl: stubFetch });
  assert.equal(r.ok, true);
  assert.equal(r.cid, "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi");
  assert.match(r.gatewayUrl, /^https:\/\/ipfs\.io\/ipfs\//);
});

test("free publish with no key and no relayer keeps the record local and says so plainly", async () => {
  const r = await Ipfs.publishBirthRecordFree({ gtin: GTIN, serial: "HON2026A001" }, { fetchImpl: async () => { throw new Error("must not be called"); } });
  assert.equal(r.ok, false);
  assert.equal(r.error, "ipfs-no-key-no-relayer");
  assert.match(r.detail, /NOT on IPFS/);
});

test("free publish with no key uses the relayer store, and says it is not IPFS", async () => {
  const record = { gtin: GTIN, serial: "HON2026A001", product: "Wildflower Honey 500g" };
  const stubFetch = async (url, opts) => {
    assert.match(url, /publish-record$/);
    const body = JSON.parse(opts.body);
    assert.equal(body.record.serial, "HON2026A001");
    assert.equal(body.record.concealedCodes, undefined);
    return { ok: true, status: 200, json: async () => ({ ok: true, hash: "0x" + "a".repeat(64), url: "/record/0x" + "a".repeat(64), storage: "relayer" }) };
  };
  const r = await Ipfs.publishBirthRecordFree(record, { relayerUrl: "https://trueorigin-relayer.trueorigin.workers.dev", fetchImpl: stubFetch });
  assert.equal(r.ok, true);
  assert.equal(r.storage, "relayer");
  assert.match(r.note, /NOT on IPFS/);
  const fetched = await Ipfs.fetchBirthRecordFromRelayer("https://trueorigin-relayer.trueorigin.workers.dev", "0x" + "a".repeat(64), { fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ record }) }) });
  assert.equal(fetched.ok, true);
  assert.deepEqual(fetched.record, record);
});

test("free publish with a key still goes to IPFS first", async () => {
  const stubFetch = async (url) => {
    assert.match(url, /pinata/);
    return { ok: true, status: 200, json: async () => ({ IpfsHash: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi" }) };
  };
  const r = await Ipfs.publishBirthRecordFree({ gtin: GTIN, serial: "HON2026A001" }, { pinataJwt: "test-jwt", fetchImpl: stubFetch });
  assert.equal(r.ok, true);
  assert.equal(r.storage, "ipfs");
  assert.equal(r.cid, "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi");
});

test("IPFS fetch by CID tries public gateways and returns the record", async () => {
  const record = { gtin: GTIN, serial: "HON2026A001", product: "Wildflower Honey 500g" };
  const stubFetch = async () => ({ ok: true, status: 200, json: async () => record });
  const r = await Ipfs.fetchBirthRecordByCid("bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi", { fetchImpl: stubFetch });
  assert.equal(r.ok, true);
  assert.deepEqual(r.record, record);
  assert.equal(Ipfs.isCid("not-a-cid"), false);
  assert.equal(Ipfs.isCid("bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi"), true);
});

test("batch validation: a clean batch passes, a bad batch lists every bad unit", async () => {
  const serials = await Identity.generateWalletSerials("SUNR", "HONE", 3);
  const codes = Identity.generateConcealedCodes(3);
  const good = await Identity.validateBatch({ gtin: GTIN, companyPrefix: "SUNR", productPrefix: "HONE", expiry: "20 Nov 2028", serials, concealedCodes: codes });
  assert.equal(good.ok, true);
  assert.deepEqual(good.errors, []);
  const badSerial = serials[0].slice(0, 10) + (serials[0][10] === "A" ? "B" : "A") + serials[0].slice(11);
  const bad = await Identity.validateBatch({
    gtin: "09506000134353", companyPrefix: "SUN", productPrefix: "HONE",
    expiry: "1 Jan 2020", serials: [serials[0], serials[0], badSerial], concealedCodes: [codes[0], codes[0], "SHORT"],
  });
  assert.equal(bad.ok, false);
  const messages = bad.errors.map((e) => `unit ${e.unit}: ${e.error}`).join(" | ");
  assert.match(messages, /GTIN check digit/);
  assert.match(messages, /Company prefix/);
  assert.match(messages, /Expiry date must be in the future/);
  assert.match(messages, /unit 2: Duplicate serial/);
  assert.match(messages, /unit 3: Serial checksum does not match/);
  assert.match(messages, /unit 2: Duplicate concealed code/);
  assert.match(messages, /unit 3: Concealed code must be 8 characters/);
  const tooBig = await Identity.validateBatch({
    gtin: GTIN, companyPrefix: "SUNR", productPrefix: "HONE", expiry: "20 Nov 2028",
    serials: await Identity.generateWalletSerials("SUNR", "HONE", 21),
    concealedCodes: Identity.generateConcealedCodes(21),
  });
  assert.equal(tooBig.ok, false);
  assert.match(tooBig.errors.map((e) => e.error).join(" "), /at most 20 per batch/);
});

test("concealed codes export encrypts and decrypts with a passphrase", async () => {
  const pack = { serials: [{ serial: "HON2026A001", concealedCode: "ABCDEFGH" }] };
  const enc = await Identity.encryptJsonWithPassphrase(pack, "correct horse battery staple");
  assert.equal(enc.version, 1);
  assert.equal(enc.cipher, "AES-GCM-256");
  assert.notEqual(JSON.stringify(enc), JSON.stringify(pack));
  const back = await Identity.decryptJsonWithPassphrase(enc, "correct horse battery staple");
  assert.deepEqual(back, pack);
  await assert.rejects(Identity.decryptJsonWithPassphrase(enc, "wrong passphrase"));
  await assert.rejects(Identity.encryptJsonWithPassphrase(pack, "short"));
});

test("scan anomaly: same serial in two places within a day is flagged", () => {
  const scans = [
    { at: new Date(NOW - 2 * 60 * 60 * 1000).toISOString(), place: "Paris, France", kind: "scan" },
    { at: new Date(NOW - 1 * 60 * 60 * 1000).toISOString(), place: "London, United Kingdom", kind: "scan" },
  ];
  const a = Verify.detectScanAnomaly(scans, "Tokyo, Japan", NOW);
  assert.equal(a.flagged, true);
  assert.deepEqual(a.places, ["Paris, France", "London, United Kingdom"]);
  assert.match(a.reason, /cannot be in two places at once/);
  const quiet = Verify.detectScanAnomaly([{ at: new Date(NOW).toISOString(), place: "Paris, France", kind: "scan" }], "Paris, France", NOW);
  assert.equal(quiet.flagged, false);
});

test("demo verdict flags the anomaly on HON2026A002", () => {
  const v = Verify.verdictFor("HON2026A002", "Tokyo, Japan", { now: NOW });
  assert.equal(v.level, "amber");
  assert.equal(v.anomaly.flagged, true);
  assert.match(v.detail, /Warning: This serial has been seen in 2 different places/);
});

test("authorised seller registry: listed seller, unlisted place, add a seller", () => {
  const listed = Verify.checkSeller("Sunrise Bee Farm", "London, United Kingdom");
  assert.equal(listed.listed, true);
  assert.equal(listed.seller.name, "London Market Store");
  const unlisted = Verify.checkSeller("Sunrise Bee Farm", "Paris, France");
  assert.equal(unlisted.listed, false);
  const added = Verify.addAuthorisedSeller("Sunrise Bee Farm", "Paris Honey Shop", "Paris, France");
  assert.equal(added.ok, true);
  assert.equal(Verify.checkSeller("Sunrise Bee Farm", "Paris, France").listed, true);
});

test("French verdicts translate the main titles", () => {
  assert.equal(Verify.setLanguage("fr"), "fr");
  assert.equal(Verify.translateTitle("Expired", "fr"), "Expiré");
  assert.equal(Verify.translateTitle("Authentic, first use", "fr"), "Authentique, première utilisation");
  const v = Verify.localizeVerdict({ title: "Expired", detail: "English detail.", level: "red" }, "fr");
  assert.equal(v.title, "Expiré");
  assert.match(v.detail, /périmé/);
  assert.equal(Verify.setLanguage("en"), "en");
  assert.equal(Verify.translateTitle("Expired", "en"), "Expired");
});

test("offline Live verdict says you are offline, Red, and does not touch the chain", async () => {
  Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
  try {
    assert.equal(Verify.isOffline(), true);
    const conn = mockConnection({});
    const v = await Verify.verdictLive("HON2026A001", GTIN, "", { now: NOW, connection: conn, ethersLib: ethers });
    assert.equal(v.level, "red");
    assert.equal(v.title, "You are offline");
    assert.equal(v.offline, true);
    assert.equal(conn.calls.length, 0);
  } finally {
    delete globalThis.navigator;
  }
});
