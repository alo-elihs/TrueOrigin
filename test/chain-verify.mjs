// TrueOrigin v0.4 verification tests.
// Run: npm run compile && node --test test/chain-verify.mjs
// Pure logic and ABI checks run locally, no network. Live checks
// read the deployed contract on Polygon Amoy and skip gracefully
// when no RPC answers. The v0.4 live checks only run when
// deployments/amoy.json says version 0.4.0, because the v0.4
// contract is deployed. The live checks run against it.
// message and pass, so a missing deploy never looks like a broken
// contract.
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
const artifact = JSON.parse(
  readFileSync(new URL("../build/ProductRegistry.json", import.meta.url), "utf8")
);
const viewsArtifact = JSON.parse(
  readFileSync(new URL("../build/ProductRegistryViews.json", import.meta.url), "utf8")
);
// The live contract is v0.4: live reads use its pinned ABI, not the
// v0.8 build artifact, whose read functions moved to the views contract.
import { V04_ABI } from "./v04-abi.mjs";
const deployment = JSON.parse(
  readFileSync(new URL("../deployments/amoy.json", import.meta.url), "utf8")
);
const liveTest = JSON.parse(
  readFileSync(new URL("../deployments/live-test.json", import.meta.url), "utf8")
);
const RPCS = [
  "https://polygon-amoy-bor-rpc.publicnode.com",
  "https://rpc-amoy.polygon.technology",
];

// v0.8: read functions live on the views contract, writes and
// events on the registry, so the presence check spans both ABIs.
const allEntries = [...artifact.abi, ...viewsArtifact.abi];
const functions = allEntries.filter((e) => e.type === "function").map((e) => e.name);
const events = allEntries.filter((e) => e.type === "event").map((e) => e.name);

async function connect() {
  for (const url of RPCS) {
    try {
      const p = new ethers.JsonRpcProvider(url);
      const network = await p.getNetwork();
      if (network.chainId === 80002n) return p;
    } catch (e) {
      // Try the next RPC.
    }
  }
  return null;
}

test("v0.4 ABI holds every verification function and event", () => {
  for (const name of [
    "makerVerificationLevel",
    "getMakerVerification",
    "getMakerProfile",
    "getMakers",
    "getMakerProducts",
    "productVerificationLevel",
    "getPrefixOwner",
    "requestVerification",
    "submitVerificationEvidence",
    "certifyMaker",
    "claimCompanyPrefix",
    "claimPrefix",
    "disputePrefix",
    "deactivateMaker",
  ]) {
    assert.ok(functions.includes(name), `missing function ${name}`);
  }
  for (const name of [
    "MakerCertified",
    "VerificationRequested",
    "VerificationEvidenceSubmitted",
    "PrefixClaimed",
    "PrefixClaimFiled",
    "PrefixDisputeResolved",
    "MakerDeactivated",
  ]) {
    assert.ok(events.includes(name), `missing event ${name}`);
  }
  for (const name of ["registerMaker", "registerBatch", "registerProduct", "makerInfo", "verifyProduct", "getProduct"]) {
    assert.ok(functions.includes(name), `missing v0.3 function ${name}`);
  }
});

test("verification levels are 0 Unverified, 1 Pending, 2 Verified, 3 Certified", () => {
  assert.equal(Verify.verificationLabel(0), "Unverified");
  assert.equal(Verify.verificationLabel(1), "Pending");
  assert.equal(Verify.verificationLabel(2), "Verified");
  assert.equal(Verify.verificationLabel(3), "Certified");
  assert.equal(Verify.verificationBadge(0), "Unverified producer");
  assert.equal(Verify.verificationBadge(3), "Certified producer");
  assert.equal(Verify.levelFromMakerInfo(true, false, true), 0);
  assert.equal(Verify.levelFromMakerInfo(true, true, false), 2);
  assert.equal(Verify.levelFromMakerInfo(false, false, false), 0);
});

test("scan verdict table by verification level", () => {
  const green = (level) => Verify.applyVerificationLevel("green", "Authentic, first use", "Record checks out.", level);
  assert.equal(green(0).level, "amber");
  assert.equal(green(0).title, "Unverified producer");
  assert.equal(green(1).level, "amber");
  assert.equal(green(1).title, "Pending verification");
  assert.equal(green(2).level, "green");
  assert.equal(green(2).verificationLabel, "Verified");
  assert.equal(green(3).level, "green");
  assert.equal(green(3).verificationLabel, "Certified");
  const amber = (level) => Verify.applyVerificationLevel("amber", "Scanned before", "Seen before.", level);
  assert.equal(amber(0).level, "amber");
  assert.equal(amber(0).title, "Unverified producer");
  assert.equal(amber(2).level, "amber");
  assert.equal(amber(2).title, "Scanned before");
  const red = (level) => Verify.applyVerificationLevel("red", "Deactivated", "Do not use.", level);
  assert.equal(red(0).level, "red");
  assert.equal(red(3).level, "red");
  assert.equal(red(3).title, "Deactivated");
});

test("v0.3 open maker is not a maker on the v0.8 contract, deployer is Verified", async () => {
  const provider = await connect();
  if (!provider) {
    console.log("chain-verify: no Amoy RPC answered, skipping live maker check");
    return;
  }
  const contract = new ethers.Contract(deployment.viewsContract, V04_ABI, provider);
  const info = await contract.makerInfo(liveTest.maker);
  assert.equal(info[0], false, "v0.3 live maker is not approved on v0.8");
  const level = Verify.levelFromMakerInfo(info[0], info[1], info[2]);
  assert.equal(level, 0, "unapproved maker maps to level 0 Unverified");
  const deployerLevel = Number(await contract.makerVerificationLevel(deployment.deployer));
  assert.equal(deployerLevel, 2, "deployer is Verified via addMaker on v0.8");
});

test("v0.8 live prefix and level checks, skipped until v0.8 deploys", async () => {
  if (deployment.version !== "0.8.0") {
    console.log("chain-verify: deployed contract is v" + deployment.version + ", not v0.8.0, skipping live prefix and level checks. Deploy v0.8 first, then rerun.");
    return;
  }
  const provider = await connect();
  if (!provider) {
    console.log("chain-verify: no Amoy RPC answered, skipping v0.4 live checks");
    return;
  }
  const contract = new ethers.Contract(deployment.viewsContract, V04_ABI, provider);
  const owner = await contract.getPrefixOwner("TEST");
  assert.ok(owner === ethers.ZeroAddress || ethers.isAddress(owner), "getPrefixOwner returns an address");
  const level = await contract.makerVerificationLevel(deployment.deployer);
  assert.equal(Number(level), 2, "deployer is Verified via addMaker");
});
