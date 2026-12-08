// Deploy ProductRegistry to Polygon Amoy testnet, chain id 80002.
// Run: npm run deploy
// Needs .env with AMOY_RPC_URL and PRIVATE_KEY for a funded test
// wallet. The script checks the chain id before it sends anything,
// and it never prints the private key. Deploy writes the contract
// address to deployments/amoy.json and prints the explorer link.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { ethers } from "ethers";

const AMOY_CHAIN_ID = 80002n;

function loadEnv(path) {
  const env = {};
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch {
    console.error("No .env file found. Copy .env.example to .env and fill it in.");
    process.exit(1);
  }
  for (const line of text.split("\n")) {
    const clean = line.trim();
    if (!clean || clean.startsWith("#")) continue;
    const eq = clean.indexOf("=");
    if (eq > 0) env[clean.slice(0, eq).trim()] = clean.slice(eq + 1).trim();
  }
  return env;
}

const env = loadEnv(new URL("../.env", import.meta.url));
if (!env.AMOY_RPC_URL || !env.PRIVATE_KEY) {
  console.error("Set AMOY_RPC_URL and PRIVATE_KEY in .env first.");
  process.exit(1);
}
if (/^0x0+$/.test(env.PRIVATE_KEY) || env.PRIVATE_KEY.length !== 66) {
  console.error("PRIVATE_KEY in .env is still the placeholder. Put a real test wallet key in .env.");
  process.exit(1);
}

const artifact = JSON.parse(
  readFileSync(new URL("../build/ProductRegistry.json", import.meta.url), "utf8")
);
if (!artifact.bytecode || artifact.bytecode === "0x") {
  console.error("No bytecode in build/ProductRegistry.json. Run npm run compile first.");
  process.exit(1);
}

const provider = new ethers.JsonRpcProvider(env.AMOY_RPC_URL);
const network = await provider.getNetwork();
console.log("Connected chain id:", network.chainId.toString());
if (network.chainId !== AMOY_CHAIN_ID) {
  console.error(`Refusing to deploy: chain id is ${network.chainId}, expected ${AMOY_CHAIN_ID} (Polygon Amoy).`);
  process.exit(1);
}

const wallet = new ethers.Wallet(env.PRIVATE_KEY, provider);
console.log("Deployer:", wallet.address);
const balance = await provider.getBalance(wallet.address);
console.log("Balance (POL):", ethers.formatEther(balance));
if (balance === 0n) {
  console.error("Deployer has no test POL. Get free test POL from https://faucet.polygon.technology first.");
  process.exit(1);
}

const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
console.log("Deploying ProductRegistry...");
const contract = await factory.deploy();
await contract.waitForDeployment();
const address = await contract.getAddress();
console.log("ProductRegistry deployed at:", address);
console.log("Explorer:", `https://amoy.polygonscan.com/address/${address}`);

console.log("Adding deployer as an approved maker...");
const tx = await contract.addMaker(wallet.address);
await tx.wait();
console.log("Maker added, tx:", tx.hash);

mkdirSync(new URL("../deployments", import.meta.url), { recursive: true });
let previousContract = null;
try {
  const prev = JSON.parse(readFileSync(new URL("../deployments/amoy.json", import.meta.url), "utf8"));
  if (prev.contract && prev.contract !== address) previousContract = prev.contract;
} catch {}
writeFileSync(
  new URL("../deployments/amoy.json", import.meta.url),
  JSON.stringify(
    {
      network: "amoy",
      chainId: 80002,
      version: "0.4.0",
      contract: address,
      previousContract,
      deployer: wallet.address,
      deployedAt: new Date().toISOString(),
      explorer: `https://amoy.polygonscan.com/address/${address}`,
    },
    null,
    2
  )
);
console.log("Wrote deployments/amoy.json");
console.log("Next step: npm run register-demo");
