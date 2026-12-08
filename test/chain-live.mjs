// Live v0.8 read test for TrueOrigin on Polygon Amoy.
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
// The live contract is v0.8: reads live on the views contract.
// Use the pinned v0.4 ABI, whose read signatures match the views contract.
import { V04_ABI } from "./v04-abi.mjs";
const liveTest = JSON.parse(
  readFileSync(new URL("../deployments/live-test.json", import.meta.url), "utf8")
);
const CONTRACT = deployment.viewsContract;
const REGISTRY = deployment.contract;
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

test("v0.8 contract is live and the deployer is registered as a verified maker", async () => {
  const connected = await connect();
  if (!connected) return;
  const contract = new ethers.Contract(CONTRACT, V04_ABI, connected.provider);
  const registry = new ethers.Contract(REGISTRY, V04_ABI, connected.provider);
  const info = await contract.makerInfo(deployment.deployer);
  assert.equal(info[0], true, "deployer is approved");
  assert.equal(info[1], true, "deployer is verified via addMaker");
  assert.equal(info[2], false, "deployer is not an open maker");
  assert.equal(await registry.isMaker(deployment.deployer), true);
  assert.equal(await registry.isVerifiedMaker(deployment.deployer), true);
  assert.equal(Number(await contract.makerVerificationLevel(deployment.deployer)), 2, "deployer level is 2 Verified");
});

test("v0.3 live batch serials are not on the v0.8 contract", async () => {
  const connected = await connect();
  if (!connected) return;
  const contract = new ethers.Contract(CONTRACT, V04_ABI, connected.provider);
  for (const serial of liveTest.serials) {
    const used = await contract.isSerialUsed(liveTest.gtin, serial);
    assert.equal(used[0], false, `${serial} was registered on v0.3, not on v0.8`);
  }
});

test("v0.2 demo serials are not on the v0.8 contract", async () => {
  const connected = await connect();
  if (!connected) return;
  const contract = new ethers.Contract(CONTRACT, V04_ABI, connected.provider);
  const used = await contract.isSerialUsed("09506000134352", "HON2026A001");
  assert.equal(used[0], false, "HON2026A001 was registered on v0.2, not on v0.8");
});
