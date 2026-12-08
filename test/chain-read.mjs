// Live read test for TrueOrigin on Polygon Amoy, v0.8.
// Reads only. No wallet, no private key, no gas.
// Run: node --test test/chain-read.mjs
// Uses the public RPC first, then the backup RPC, the same order as
// scan.html. Skips gracefully if neither RPC answers, so a bad network
// does not look like a broken contract.
// v0.8: the v0.3 live test batch lives on the retired v0.3 contract,
// so this test now checks the v0.8 contract answers and the v0.3
// batch is correctly absent from it.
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
const examples = {
  products: [
    {
      name: liveTest.product,
      maker: liveTest.makerName,
      makerLocation: "Test, Amoy",
      gtin: liveTest.gtin,
      batch: liveTest.batch,
      produced: "8 Dec 2026",
      expiry: "8 Dec 2027",
      labResult: "Passed. Live Amoy test registration, v0.3.",
      certificates: [],
      serials: liveTest.serials.map((serial) => ({ serial })),
    },
  ],
};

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

test("live v0.8 contract answers on Amoy and the v0.3 batch is not on it", async () => {
  const connected = await connect();
  if (!connected) return;
  const { provider } = connected;
  const contract = new ethers.Contract(CONTRACT, V04_ABI, provider);
  const registry = new ethers.Contract(REGISTRY, V04_ABI, provider);

  // The v0.8 deployer is a Verified maker, level 2, via addMaker.
  assert.equal(Number(await contract.makerVerificationLevel(deployment.deployer)), 2, "deployer is Verified on v0.8");
  assert.equal(await registry.isMaker(deployment.deployer), true, "deployer is a maker on v0.8");

  for (const product of examples.products) {
    const serial = product.serials[0].serial;
    const used = await contract.isSerialUsed(product.gtin, serial);
    assert.equal(used[0], false, `${serial} was registered on v0.3, not on v0.8`);
    const verdict = await contract.verifyProduct(product.gtin, serial, ethers.ZeroHash);
    assert.equal(verdict[0], false, "verifyProduct reports v0.3 serial not found on v0.8");
  }
});

test("a demo serial that was never registered is not on chain", async () => {
  const connected = await connect();
  if (!connected) return;
  const { provider } = connected;
  const contract = new ethers.Contract(CONTRACT, V04_ABI, provider);
  const used = await contract.isSerialUsed("09506000134352", "HON2026A002");
  assert.equal(used[0], false, "HON2026A002 was never registered on chain");
  const verdict = await contract.verifyProduct(
    "09506000134352",
    "HON2026A002",
    ethers.ZeroHash
  );
  assert.equal(verdict[0], false, "verifyProduct reports not found");
});
