// Live v0.3 read test for TrueOrigin on Polygon Amoy.
// Reads only. No wallet, no private key, no gas.
// Run: node --test test/chain-live.mjs
// Uses deployments/amoy.json and deployments/live-test.json.
// Skips gracefully if neither RPC answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ethers } from "ethers";
import { canonicalBirthJson } from "../scripts/canonical.mjs";

const deployment = JSON.parse(
  readFileSync(new URL("../deployments/amoy.json", import.meta.url), "utf8")
);
const artifact = JSON.parse(
  readFileSync(new URL("../build/ProductRegistry.json", import.meta.url), "utf8")
);
const liveTest = JSON.parse(
  readFileSync(new URL("../deployments/live-test.json", import.meta.url), "utf8")
);
const CONTRACT = deployment.contract;
const RPCS = [
  "https://polygon-amoy-bor-rpc.publicnode.com",
  "https://rpc-amoy.polygon.technology",
];

async function connect() {
  for (const url of RPCS) {
    try {
      const provider = new ethers.JsonRpcProvider(url);
      const network = await provider.getNetwork();
      assert.equal(network.chainId, 80002n, "chain id must be Amoy 80002");
      return { provider, url };
    } catch (e) {
      // Try the next RPC.
    }
  }
  return null;
}

test("v0.3 contract is live and the open maker is registered as open, not verified", async () => {
  const connected = await connect();
  if (!connected) return;
  const contract = new ethers.Contract(CONTRACT, artifact.abi, connected.provider);
  const info = await contract.makerInfo(liveTest.maker);
  assert.equal(info[0], true, "live maker is approved");
  assert.equal(info[1], false, "live maker is not verified");
  assert.equal(info[2], true, "live maker is open");
  assert.equal(info[3], "TrueOrigin Live Maker");
  assert.equal(await contract.isMaker(liveTest.maker), true);
  assert.equal(await contract.isVerifiedMaker(liveTest.maker), false);
});

test("v0.3 live batch serials verify on chain", async () => {
  const connected = await connect();
  if (!connected) return;
  const contract = new ethers.Contract(CONTRACT, artifact.abi, connected.provider);
  const product = {
    name: liveTest.product,
    maker: liveTest.makerName,
    makerLocation: "Test, Amoy",
    gtin: liveTest.gtin,
    batch: liveTest.batch,
    produced: "8 Dec 2026",
    expiry: "8 Dec 2027",
    labResult: "Passed. Live Amoy test registration, v0.3.",
    certificates: [],
  };
  for (const serial of liveTest.serials) {
    const expectedHash = ethers.keccak256(
      ethers.toUtf8Bytes(canonicalBirthJson(product, serial))
    );
    const used = await contract.isSerialUsed(liveTest.gtin, serial);
    assert.equal(used[0], true, `${serial} must exist on chain`);
    assert.equal(used[1], 0n, `${serial} scan count starts at 0`);
    const onChain = await contract.getProduct(liveTest.gtin, serial);
    assert.equal(onChain.productHash, expectedHash, `${serial} hash must match`);
    assert.equal(onChain.maker.toLowerCase(), liveTest.maker.toLowerCase());
    assert.equal(onChain.deactivated, false);
    const verdict = await contract.verifyProduct(liveTest.gtin, serial, expectedHash);
    assert.equal(verdict[0], true, "verifyProduct exists");
    assert.equal(verdict[1], true, "verifyProduct hashMatches");
    assert.equal(verdict[3], true, "verifyProduct signatureOk");
  }
});

test("v0.2 demo serials are not on the v0.3 contract", async () => {
  const connected = await connect();
  if (!connected) return;
  const contract = new ethers.Contract(CONTRACT, artifact.abi, connected.provider);
  const used = await contract.isSerialUsed("09506000134352", "HON2026A001");
  assert.equal(used[0], false, "HON2026A001 was registered on v0.2, not on v0.3");
});
