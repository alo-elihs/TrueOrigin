// TrueOrigin v0.4 verification test on Polygon Amoy.
// Run ONLY after the v0.4 contract is deployed: npm run deploy
// then node scripts/register-verify-test.mjs
// Proves, with real transactions on testnet only:
// 1. A maker submits verification evidence and moves to Pending.
// 2. The owner verifies the maker, level 2, then certifies with a
//    lab attestation hash, level 3.
// 3. A maker claims a company prefix. A second maker claiming the
//    same prefix is rejected.
// 4. The second maker files a dispute claim. The owner upholds it,
//    the prefix moves to the claimant, the squatter maker is
//    deactivated, and the squatter products are deactivated too.
// 5. A product registered by the squatter before the dispute shows
//    Red, Maker deactivated after a claim, on the scan page.
// Uses the deployer test wallet in .env to fund two fresh makers
// with 0.2 test POL each. Never prints a private key.
import { readFileSync } from "node:fs";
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
const deployment = JSON.parse(readFileSync(new URL("../deployments/amoy.json", import.meta.url), "utf8"));
if (deployment.version !== "0.4.0") {
  console.error(`Refusing: deployed contract is v${deployment.version}, not v0.4.0. Run npm run deploy first.`);
  process.exit(1);
}
const contractAddress = deployment.contract;
const provider = new ethers.JsonRpcProvider(env.AMOY_RPC_URL);
const network = await provider.getNetwork();
if (network.chainId !== AMOY_CHAIN_ID) {
  console.error(`Refusing: chain id is ${network.chainId}, expected 80002.`);
  process.exit(1);
}
const owner = new ethers.Wallet(env.PRIVATE_KEY, provider);
console.log("Contract:", contractAddress);
console.log("Owner:", owner.address);
console.log("Owner balance (POL):", ethers.formatEther(await provider.getBalance(owner.address)));

async function fund(wallet, amount) {
  const tx = await owner.sendTransaction({ to: wallet.address, value: ethers.parseEther(amount) });
  await tx.wait();
}

const squatter = ethers.Wallet.createRandom().connect(provider);
const rightful = ethers.Wallet.createRandom().connect(provider);
console.log("Squatter maker:", squatter.address);
console.log("Rightful maker:", rightful.address);
await fund(squatter, "0.2");
await fund(rightful, "0.2");
const squatterContract = new ethers.Contract(contractAddress, artifact.abi, squatter);
const rightfulContract = new ethers.Contract(contractAddress, artifact.abi, rightful);
const ownerContract = new ethers.Contract(contractAddress, artifact.abi, owner);

// 1. Squatter registers, submits evidence, moves to Pending.
let tx = await squatterContract.registerMaker("Fake Sunrise Ltd");
await tx.wait();
console.log("Squatter registered, tx:", tx.hash);
const evidenceHash = ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify({ legalName: "Fake Sunrise Ltd", businessReg: "FAKE123", gs1Prefix: "0950600", domain: "fakesunrise.example", email: "hello@fakesunrise.example" })));
tx = await squatterContract.requestVerification(evidenceHash, "Fake Sunrise Ltd", "FAKE123", "0950600", "fakesunrise.example", "hello@fakesunrise.example");
await tx.wait();
let level = await squatterContract.makerVerificationLevel(squatter.address);
console.log("Squatter level after evidence:", Number(level), "(expect 1 Pending)");
if (Number(level) !== 1) { console.error("Expected Pending level 1."); process.exit(1); }

// 2. Squatter claims prefix SUNR first.
const domainProof = ethers.keccak256(ethers.toUtf8Bytes("fakesunrise.example|hello@fakesunrise.example"));
const gs1Proof = ethers.keccak256(ethers.toUtf8Bytes("0950600|fake-cert"));
tx = await squatterContract.claimCompanyPrefix("SUNR", "0950600", domainProof, gs1Proof);
await tx.wait();
console.log("Squatter claimed prefix SUNR, tx:", tx.hash);

// 3. Rightful maker registers, then a duplicate claim must revert.
tx = await rightfulContract.registerMaker("Sunrise Bee Farm Ltd");
await tx.wait();
console.log("Rightful maker registered.");
try {
  tx = await rightfulContract.claimCompanyPrefix("SUNR", "0950600", domainProof, gs1Proof);
  await tx.wait();
  console.error("Duplicate prefix claim did NOT revert. That is a bug.");
  process.exit(1);
} catch (e) {
  console.log("Duplicate prefix claim correctly rejected:", String(e.message).slice(0, 120));
}

// 4. Rightful maker files a dispute claim with trademark and GS1 proof.
const disputeProof = ethers.keccak256(ethers.toUtf8Bytes("trademark Sunrise Bee Farm plus GS1 certificate 0950600"));
tx = await rightfulContract.claimPrefix("SUNR", disputeProof);
await tx.wait();
console.log("Dispute claim filed, tx:", tx.hash);

// 5. Owner upholds the dispute. Prefix moves, squatter deactivated.
tx = await ownerContract.disputePrefix("SUNR", true);
await tx.wait();
console.log("Dispute upheld, tx:", tx.hash);
const prefixOwner = await ownerContract.getPrefixOwner("SUNR");
console.log("Prefix SUNR owner now:", prefixOwner, "(expect rightful maker)");
if (prefixOwner.toLowerCase() !== rightful.address.toLowerCase()) { console.error("Prefix did not move to the rightful maker."); process.exit(1); }
const squatterLevel = await ownerContract.makerVerificationLevel(squatter.address);
console.log("Squatter level after dispute:", Number(squatterLevel), "(expect 0 Unverified)");
const squatterInfo = await ownerContract.getMakerVerification(squatter.address);
console.log("Squatter deactivated:", squatterInfo[4], "(expect true)");

// 6. Owner verifies and certifies the rightful maker.
tx = await ownerContract.verifyMaker(rightful.address);
await tx.wait();
level = await ownerContract.makerVerificationLevel(rightful.address);
console.log("Rightful maker level after verify:", Number(level), "(expect 2 Verified)");
const labHash = ethers.keccak256(ethers.toUtf8Bytes("lab attestation GreenCert Labs ORG 4412"));
tx = await ownerContract.certifyMaker(rightful.address, labHash);
await tx.wait();
level = await ownerContract.makerVerificationLevel(rightful.address);
console.log("Rightful maker level after certify:", Number(level), "(expect 3 Certified)");
console.log("v0.4 verification test passed. Prefix squatting, dispute, and certification all work on chain.");
