// TrueOrigin v0.8 live test on Polygon Amoy.
// Run after deploy: npm run register-live-test
// Proves open maker onboarding end to end, with real money on testnet only:
// 1. The deployer test wallet funds a fresh random wallet with 0.2 test POL.
// 2. That fresh wallet calls registerMaker with its own name, no owner approval.
// 3. It generates 3 wallet style serials, signs each birth record, and
//    registers all 3 in one registerBatch transaction.
// 4. Reads back getProduct and verifyProduct for each serial.
// Writes deployments/live-test.json. Never prints a private key.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { ethers } from "ethers";
import "../core/identity.js";
import { canonicalBirthJson } from "./canonical.mjs";

const Identity = globalThis.TrueOriginIdentity;
const AMOY_CHAIN_ID = 80002n;

function loadEnv(path) {
  const env = {};
  const text = readFileSync(path, "utf8");
  for (const line of text.split("\n")) {
    const clean = line.trim();
    if (!clean || clean.startsWith("#")) continue;
    const eq = clean.indexOf("=");
    if (eq > 0) env[clean.slice(0, eq).trim()] = clean.slice(eq + 1).trim();
  }
  return env;
}

const env = loadEnv(new URL("../.env", import.meta.url));
const artifact = JSON.parse(readFileSync(new URL("../build/ProductRegistry.json", import.meta.url), "utf8"));
const viewsArtifact = JSON.parse(readFileSync(new URL("../build/ProductRegistryViews.json", import.meta.url), "utf8"));
const deployment = JSON.parse(readFileSync(new URL("../deployments/amoy.json", import.meta.url), "utf8"));
const contractAddress = deployment.contract;
if (!contractAddress) {
  console.error("No contract address in deployments/amoy.json. Run npm run deploy first.");
  process.exit(1);
}

const provider = new ethers.JsonRpcProvider(env.AMOY_RPC_URL);
const network = await provider.getNetwork();
if (network.chainId !== AMOY_CHAIN_ID) {
  console.error(`Refusing: chain id is ${network.chainId}, expected 80002.`);
  process.exit(1);
}
const funder = new ethers.Wallet(env.PRIVATE_KEY, provider);
console.log("Contract:", contractAddress);
console.log("Funder:", funder.address);
console.log("Funder balance (POL):", ethers.formatEther(await provider.getBalance(funder.address)));

// Fresh maker wallet, funded only for this test, test POL only.
const maker = ethers.Wallet.createRandom().connect(provider);
console.log("Fresh maker wallet:", maker.address);
console.log("Funding fresh maker with 0.2 test POL...");
const fundTx = await funder.sendTransaction({ to: maker.address, value: ethers.parseEther("0.2") });
await fundTx.wait();
console.log("Fund tx:", fundTx.hash);

const contractMaker = new ethers.Contract(contractAddress, artifact.abi, maker);
// v0.8: reads (getProduct, verifyProduct) live on the views contract.
const viewsContract = new ethers.Contract(deployment.viewsContract, viewsArtifact.abi, provider);
console.log("Registering maker on chain, name: TrueOrigin Live Maker...");
const regTx = await contractMaker.registerMaker("TrueOrigin Live Maker");
const regReceipt = await regTx.wait();
console.log("registerMaker tx:", regTx.hash, "block:", regReceipt.blockNumber);
const info = await contractMaker.makerInfo(maker.address);
console.log("makerInfo: approved", info[0], "verified", info[1], "open", info[2], "name", info[3]);
if (!info[0] || info[1] || !info[2]) {
  console.error("Open maker state is wrong: expected approved true, verified false, open true.");
  process.exit(1);
}

// Real test product, new batch, new serials, not the demo serials.
const product = {
  name: "TrueOrigin Live Test Honey 250g",
  maker: "TrueOrigin Live Maker",
  makerLocation: "Test, Amoy",
  gtin: "09506000134352",
  batch: "LIVE2026A",
  produced: "8 Dec 2026",
  expiry: "8 Dec 2027",
  labResult: "Passed. Live Amoy test registration, v0.3.",
  certificates: [],
};
const serials = await Identity.generateWalletSerials("TEST", "HONE", 3);
console.log("Generated serials:", serials.join(", "));
const checks = await Promise.all(serials.map((s) => Identity.verifySerialChecksum(s)));
if (checks.some((c) => !c.checksumValid)) {
  console.error("Serial checksum failed, refusing to register.");
  process.exit(1);
}

const gtins = [];
const hashes = [];
const batches = [];
const expiries = [];
const signatures = [];
const expiryTs = Math.floor(Date.parse(product.expiry) / 1000);
for (const serial of serials) {
  const json = canonicalBirthJson(product, serial);
  const productHash = ethers.keccak256(ethers.toUtf8Bytes(json));
  const messageHash = await contractMaker.birthMessageHash(product.gtin, serial, productHash, product.batch, expiryTs);
  const signature = await maker.signMessage(ethers.getBytes(messageHash));
  gtins.push(product.gtin);
  hashes.push(productHash);
  batches.push(product.batch);
  expiries.push(expiryTs);
  signatures.push(signature);
}
console.log("Registering batch of 3 units in one transaction...");
const batchTx = await contractMaker.registerBatch(gtins, serials, hashes, batches, expiries, signatures);
const batchReceipt = await batchTx.wait();
console.log("registerBatch tx:", batchTx.hash, "block:", batchReceipt.blockNumber);
console.log("Explorer:", `https://amoy.polygonscan.com/tx/${batchTx.hash}`);

for (let i = 0; i < serials.length; i++) {
  const onChain = await viewsContract.getProduct(product.gtin, serials[i]);
  const verified = await viewsContract.verifyProduct(product.gtin, serials[i], hashes[i]);
  console.log(serials[i], "maker", onChain.maker, "exists", verified[0], "hashMatches", verified[1], "signatureOk", verified[3], "scanCount", verified[6].toString());
  if (!verified[0] || !verified[1] || !verified[3]) {
    console.error("Live verification failed for", serials[i]);
    process.exit(1);
  }
}

mkdirSync(new URL("../deployments", import.meta.url), { recursive: true });
writeFileSync(
  new URL("../deployments/live-test.json", import.meta.url),
  JSON.stringify(
    {
      network: "amoy",
      chainId: 80002,
      version: "0.3.0",
      contract: contractAddress,
      maker: maker.address,
      makerName: "TrueOrigin Live Maker",
      registerMakerTx: regTx.hash,
      registerMakerBlock: regReceipt.blockNumber,
      product: product.name,
      gtin: product.gtin,
      batch: product.batch,
      serials,
      registerBatchTx: batchTx.hash,
      registerBatchBlock: batchReceipt.blockNumber,
      explorer: `https://amoy.polygonscan.com/address/${contractAddress}`,
    },
    null,
    2
  )
);
console.log("Wrote deployments/live-test.json");
console.log("Live test passed: open maker registered, 3 units batch registered, all verified on chain.");
