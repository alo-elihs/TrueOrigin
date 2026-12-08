// Live read test for TrueOrigin on Polygon Amoy, v0.3.
// Reads only. No wallet, no private key, no gas.
// Run: node --test test/chain-read.mjs
// Uses the public RPC first, then the backup RPC, the same order as
// scan.html. Skips gracefully if neither RPC answers, so a bad network
// does not look like a broken contract.
// v0.3: the demo products live on the retired v0.2 contract, so this
// test now checks the v0.3 live test batch instead.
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

test("live contract answers on Amoy and both demo products verify", async () => {
  const connected = await connect();
  if (!connected) return;
  const { provider, url } = connected;
  const contract = new ethers.Contract(CONTRACT, artifact.abi, provider);

  for (const product of examples.products) {
    const serial = product.serials[0].serial;
    const expectedHash = ethers.keccak256(
      ethers.toUtf8Bytes(canonicalBirthJson(product, serial))
    );
    const used = await contract.isSerialUsed(product.gtin, serial);
    assert.equal(used[0], true, `${serial} must exist on chain via ${url}`);
    assert.equal(used[1], 0n, `${serial} scan count starts at 0`);
    assert.equal(used[2], false, `${serial} concealed code unused`);

    const onChain = await contract.getProduct(product.gtin, serial);
    assert.equal(
      onChain.productHash,
      expectedHash,
      `${serial} on chain hash must equal the canonical off chain hash`
    );
    assert.equal(onChain.maker.toLowerCase(), liveTest.maker.toLowerCase(), "maker is the live test maker");
    assert.equal(onChain.deactivated, false, "demo product is not deactivated");

    const verdict = await contract.verifyProduct(
      product.gtin,
      serial,
      expectedHash
    );
    assert.equal(verdict[0], true, "verifyProduct exists");
    assert.equal(verdict[1], true, "verifyProduct hashMatches");
    assert.equal(verdict[3], true, "verifyProduct signatureOk");
    assert.equal(verdict[4], false, "verifyProduct not deactivated");
    assert.equal(verdict[5], false, "verifyProduct concealed not used");

    const events = await contract.getEvents(product.gtin, serial);
    assert.equal(
      events.length,
      0,
      "no journey events were stored on chain by register-demo, journey comes from off chain demo data"
    );
  }
});

test("a demo serial that was never registered is not on chain", async () => {
  const connected = await connect();
  if (!connected) return;
  const { provider } = connected;
  const contract = new ethers.Contract(CONTRACT, artifact.abi, provider);
  const used = await contract.isSerialUsed("09506000134352", "HON2026A002");
  assert.equal(used[0], false, "HON2026A002 was never registered on chain");
  const verdict = await contract.verifyProduct(
    "09506000134352",
    "HON2026A002",
    ethers.ZeroHash
  );
  assert.equal(verdict[0], false, "verifyProduct reports not found");
});
