// Generate config.js, the single generated config for TrueOrigin.
//
// Source of truth is VERSION.json (version, contract address, chain
// id, relayer URL). The ABI comes from build/ProductRegistry.json,
// which `npm run compile` regenerates from contracts/.
// Run: node scripts/generate-config.mjs
// Check: node scripts/generate-config.mjs --check
//   (exits 1 when the committed config.js does not match what this
//   script would generate, so CI catches a stale config.)
//
// Why config.js lives at the repo root, not build/config.json:
// build/ is gitignored, so anything generated there is not tracked
// and cannot be the shared source of truth. config.js is tracked.
//
// What still duplicates the address and ABI, and why:
// producer.html, scan.html, verify.js, makers.html, and
// relayer/chain.mjs each carry their own inline copy of the contract
// address and a minimal ABI, because those pages are owned by other
// workstreams and were not rewired in v0.8. Do not edit the address
// in any of those files on its own. Edit VERSION.json, run this
// script, then update each copy in the same change, or rewire the
// pages to load config.js and read window.TrueOriginConfig. Until
// that rewire lands, this file plus VERSION.json are the files to
// edit, and the inline copies are the files to keep in sync.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, root), "utf8"));

const version = readJson("VERSION.json");
const artifact = readJson("build/ProductRegistry.json");
// v0.8: reads live on a second contract, ProductRegistryViews, so the
// config carries its ABI too. `abi` stays the registry ABI on its own
// (writes plus the small reads writes need); `viewsAbi` is the read
// only contract. Pages and the relayer call read functions through
// the views contract and writes through the registry contract.
const viewsArtifact = readJson("build/ProductRegistryViews.json");

const config = {
  version: version.version,
  versionStatus: version.versionStatus,
  contractVersion: version.contractVersion,
  contractName: version.contractName,
  contract: version.contract,
  chainId: version.chainId,
  chain: version.chain,
  mainnetChainId: version.mainnetChainId,
  explorer: version.explorer,
  rpcs: version.rpcs,
  relayerUrl: version.relayerUrl,
  relayerStatus: version.relayerStatus,
  auditStatus: version.auditStatus,
  liveSiteVersion: version.liveSiteVersion,
  abi: artifact.abi,
  viewsAbi: viewsArtifact.abi,
};

const rendered =
  "// TrueOrigin config, GENERATED. Do not edit by hand.\n" +
  "// Regenerate with: node scripts/generate-config.mjs\n" +
  "// Source of truth: VERSION.json (address, chain, relayer URL)\n" +
  "// plus build/ProductRegistry.json (registry ABI) and\n" +
  "// build/ProductRegistryViews.json (views ABI), both from\n" +
  "// `npm run compile`.\n" +
  "// Pages should read window.TrueOriginConfig instead of keeping\n" +
  "// their own copy of the address and ABI. See the header of\n" +
  "// scripts/generate-config.mjs for the copies still to rewire.\n" +
  "window.TrueOriginConfig = " +
  JSON.stringify(config, null, 2) +
  ";\n";

if (process.argv.includes("--check")) {
  const current = readFileSync(new URL("config.js", root), "utf8");
  if (current !== rendered) {
    console.error("config.js is stale. Run: node scripts/generate-config.mjs");
    process.exit(1);
  }
  console.log("config.js is up to date.");
} else {
  writeFileSync(new URL("config.js", root), rendered);
  console.log(
    `Wrote config.js: contract ${config.contract}, chain ${config.chainId}, ABI entries ${config.abi.length}, views ABI entries ${config.viewsAbi.length}.`
  );
}
