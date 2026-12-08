// Browser scan flow test, run in Node against the live Amoy contract, v0.3.
// Loads the real browser files core/identity.js, core/ledger.js and
// verify.js, with ethers from node_modules standing in for the CDN
// UMD build the page loads. Reads only, no wallet, no private key.
// Run: node --test test/chain-scan.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import { ethers } from "ethers";

globalThis.ethers = ethers;

for (const file of ["core/identity.js", "core/ledger.js", "verify.js"]) {
  runInThisContext(readFileSync(new URL("../" + file, import.meta.url), "utf8"), {
    filename: file,
  });
}

const Verify = globalThis.TrueOriginVerify;
const Identity = globalThis.TrueOriginIdentity;
const liveTest = JSON.parse(
  readFileSync(new URL("../deployments/live-test.json", import.meta.url), "utf8")
);
const LIVE_SERIAL = liveTest.serials[0];
const LIVE_GTIN = liveTest.gtin;

test("chain config points at the live v0.3 Amoy contract", () => {
  assert.equal(Verify.chain.address, "0xf85a2cd23950A0E6aedf310Ffb88cbf9110966b5");
  assert.equal(Verify.chain.chainId, 80002);
  assert.equal(Verify.chain.rpcs[0], "https://polygon-amoy-bor-rpc.publicnode.com");
  assert.ok(Verify.chain.abi.some((f) => f.startsWith("function verifyProduct")));
  assert.ok(Verify.chain.abi.some((f) => f.startsWith("function getProduct")));
  assert.ok(Verify.chain.abi.some((f) => f.startsWith("function getEvents")));
  assert.ok(Verify.chain.abi.some((f) => f.startsWith("function isSerialUsed")));
  assert.equal(typeof Verify.verdictLive, "function");
});

test("live serial verifies on chain, Green, in Live mode", async () => {
  const v = await Verify.verdictLive(LIVE_SERIAL, LIVE_GTIN, "");
  assert.equal(v.source, "live");
  assert.equal(v.level, "green");
  assert.equal(v.chainAvailable, true);
  assert.equal(v.chain.scanCount, 0);
  assert.equal(v.chain.concealedUsed, false);
  assert.equal(v.chain.deactivated, false);
  assert.equal(v.chain.signatureOk, true);
  assert.equal(v.chain.maker.toLowerCase(), liveTest.maker.toLowerCase());
  assert.equal(v.product.name, "Product registered on chain");
});

test("live serial verifies on chain, Green, in Test mode too", async () => {
  const v = await Verify.verdictOnChain(LIVE_SERIAL, LIVE_GTIN, "");
  assert.equal(v.source, "chain");
  assert.equal(v.level, "green");
});

test("v0.2 demo serial is Not registered in Live mode, Red", async () => {
  const v = await Verify.verdictLive("HON2026A001", "", "");
  assert.equal(v.source, "live");
  assert.equal(v.level, "red");
  assert.equal(v.title, "Not registered on TrueOrigin");
});

test("HON2026A002 is not on chain, falls back to demo in Test mode, Amber", async () => {
  const v = await Verify.verdictOnChain("HON2026A002", "", "");
  assert.equal(v.source, "demo");
  assert.equal(v.chainAvailable, true);
  assert.equal(v.level, "amber");
  assert.match(v.chainNotice, /not registered on the Polygon Amoy contract/);
  assert.equal(v.product.name, "Wildflower Honey 500g");
});

test("HON2026A003 and OLV2026B002 fall back to demo in Test mode, Red", async () => {
  const used = await Verify.verdictOnChain("HON2026A003", "", "");
  assert.equal(used.source, "demo");
  assert.equal(used.level, "red");
  const recalled = await Verify.verdictOnChain("OLV2026B002", "", "");
  assert.equal(recalled.source, "demo");
  assert.equal(recalled.level, "red");
});

test("unknown serial is Not registered in Live mode, Red", async () => {
  const v = await Verify.verdictLive("UNKNOWN123", "09506000134352", "");
  assert.equal(v.source, "live");
  assert.equal(v.level, "red");
  assert.equal(v.title, "Not registered on TrueOrigin");
});

test("wallet serial with a bad checksum is Red before any chain call, Live mode", async () => {
  const good = await Identity.generateWalletSerial("SUNR", "HONE");
  const parsed = await Identity.parseSerial(good);
  assert.equal(parsed.checksumValid, true);
  const bad = good.slice(0, 10) + (good[10] === "A" ? "B" : "A") + good.slice(11);
  const v = await Verify.verdictLive(bad, "", "");
  assert.equal(v.source, "live");
  assert.equal(v.level, "red");
  assert.match(v.title, /Checksum does not match/);
});

test("fresh wallet serial with a GTIN is Not registered in Live mode, Red", async () => {
  const serial = await Identity.generateWalletSerial("SUNR", "HONE");
  const v = await Verify.verdictLive(serial, "09506000134352", "");
  assert.equal(v.source, "live");
  assert.equal(v.level, "red");
  assert.equal(v.title, "Not registered on TrueOrigin");
});

test("without ethers Live mode says the chain could not be reached, Red", async () => {
  const saved = globalThis.ethers;
  delete globalThis.ethers;
  try {
    const v = await Verify.verdictLive(LIVE_SERIAL, LIVE_GTIN, "");
    assert.equal(v.source, "live");
    assert.equal(v.level, "red");
    assert.equal(v.title, "Chain could not be reached");
  } finally {
    globalThis.ethers = saved;
  }
});
