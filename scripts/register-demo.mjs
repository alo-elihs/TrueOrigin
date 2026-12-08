// Register the two demo products on the deployed Amoy contract.
// Run after deploy: npm run register-demo
// Reads data/examples.json, generates a fresh wallet serial for the
// first unit of each product, builds the canonical birth record,
// hashes it, signs the birth message with the maker wallet, and
// calls registerProduct on chain. Skips a serial that is already
// registered.
// v0.8: the contract only accepts 24 character wallet serials with
// a valid checksum, checked on chain. The legacy demo serials in
// data/examples.json (HON2026A001, OLV2026B001) stay readable on
// the old contracts that hold them, but they cannot be newly
// registered here, so this script generates wallet serials instead.
// The off chain registration flow must check the serial checksum
// first. A wallet style serial with a bad checksum is rejected here,
// before any transaction is sent.
import { readFileSync } from "node:fs";
import { ethers } from "ethers";
import "../core/identity.js";
import { canonicalBirthJson } from "./canonical.mjs";

const Identity = globalThis.TrueOriginIdentity;

const AMOY_CHAIN_ID = 80002n;

// keccak256 over standard ABI encoding (Solidity abi.encode), not the
// packed encoding. Same helper as scripts/merkle-batch.mjs, kept local
// so this file stays independent. See the note there.
function keccakAbi(types, values) {
  return ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(types, values));
}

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
const artifact = JSON.parse(
  readFileSync(new URL("../build/ProductRegistry.json", import.meta.url), "utf8")
);
const deployment = JSON.parse(
  readFileSync(new URL("../deployments/amoy.json", import.meta.url), "utf8")
);
const contractAddress = deployment.contract;
if (!contractAddress) {
  console.error("No contract address in deployments/amoy.json. Run npm run deploy first.");
  process.exit(1);
}

const provider = new ethers.JsonRpcProvider(env.AMOY_RPC_URL);
const network = await provider.getNetwork();
if (network.chainId !== AMOY_CHAIN_ID) {
  console.error(`Refusing: chain id is ${network.chainId}, expected ${AMOY_CHAIN_ID}.`);
  process.exit(1);
}
const wallet = new ethers.Wallet(env.PRIVATE_KEY, provider);
const contract = new ethers.Contract(contractAddress, artifact.abi, wallet);
console.log("Contract:", contractAddress);
console.log("Maker:", wallet.address);

const examples = JSON.parse(
  readFileSync(new URL("../data/examples.json", import.meta.url), "utf8")
);

for (const product of examples.products) {
  // v0.8: fresh wallet serial per demo product. The product prefix
  // is tied to the GTIN, so the demo keeps its two products distinct.
  const productPrefix = product.gtin === "09506000134352" ? "HONE" : product.gtin === "09506000134369" ? "OLIV" : "PROD";
  const serial = await Identity.generateWalletSerial("DEMO", productPrefix);
  const parsed = await Identity.parseSerial(serial);
  if (parsed.format === "wallet" && !parsed.checksumValid) {
    console.error(`${serial} has a bad checksum, refusing to register it.`);
    process.exit(1);
  }
  const exists = await contract.productExists(
    await contract.productKey(product.gtin, serial)
  );
  if (exists) {
    console.log(`${serial} is already registered, skipping.`);
    continue;
  }
  const json = canonicalBirthJson(product, serial);
  const productHash = ethers.keccak256(ethers.toUtf8Bytes(json));
  const expiry = Math.floor(Date.parse(product.expiry) / 1000);
  const messageHash = keccakAbi(
    ["string", "string", "bytes32", "string", "uint64", "address", "uint256"],
    [product.gtin, serial, productHash, product.batch, expiry, contractAddress, AMOY_CHAIN_ID]
  );
  const signature = await wallet.signMessage(ethers.getBytes(messageHash));
  console.log(`Registering ${serial} (${product.name})...`);
  console.log("  productHash:", productHash);
  const tx = await contract.registerProduct(
    product.gtin,
    serial,
    productHash,
    product.batch,
    expiry,
    signature
  );
  const receipt = await tx.wait();
  console.log("  tx:", tx.hash);
  console.log("  explorer:", `https://amoy.polygonscan.com/tx/${tx.hash}`);
  console.log("  block:", receipt.blockNumber);
}
console.log("Done. Check the contract on https://amoy.polygonscan.com/address/" + contractAddress);
