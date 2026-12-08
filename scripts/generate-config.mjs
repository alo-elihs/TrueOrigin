// Generate config.js, the single generated config for TrueOrigin.
//
// Source of truth is VERSION.json (version, contract address, chain
// id, relayer URL). The ABI comes from build/ProductRegistry.json
// plus build/ProductRegistryViews.json, which `npm run compile`
// regenerates from contracts/. The v0.8 contract split the read
// only views into ProductRegistryViews, so the single config ABI
// the pages and the relayer call is the union of both artifacts,
// registry first, then any view entry whose signature is not
// already present. The views ABI is also emitted on its own as
// viewsAbi, for callers that talk to the views contract directly.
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
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, root), "utf8"));

const version = readJson("VERSION.json");
const artifact = readJson("build/ProductRegistry.json");
// v0.8: the read only views live in ProductRegistryViews. The
// config ABI is the union of both, so the pages and the relayer
// can call getProduct, getEvents, and the rest through one ABI.
const viewsPath = new URL("build/ProductRegistryViews.json", root);
const viewsArtifact = existsSync(viewsPath) ? readJson("build/ProductRegistryViews.json") : { abi: [] };
const signatureOf = (e) => `${e.type}:${e.name || ""}:${(e.inputs || []).map((i) => i.type).join(",")}`;
const seen = new Set(artifact.abi.map(signatureOf));
const unionAbi = [...artifact.abi];
for (const entry of viewsArtifact.abi) {
  if (!seen.has(signatureOf(entry))) {
    seen.add(signatureOf(entry));
    unionAbi.push(entry);
  }
}

const config = {
  version: version.version,
  versionStatus: version.versionStatus,
  contractVersion: version.contractVersion,
  contractName: version.contractName,
  contract: version.contract,
  viewsContract: version.viewsContract,
  directoryContract: version.directoryContract,
  chainId: version.chainId,
  chain: version.chain,
  mainnetChainId: version.mainnetChainId,
  explorer: version.explorer,
  rpcs: version.rpcs,
  relayerUrl: version.relayerUrl,
  relayerStatus: version.relayerStatus,
  auditStatus: version.auditStatus,
  liveSiteVersion: version.liveSiteVersion,
  abi: unionAbi,
  viewsAbi: viewsArtifact.abi,
};

const rendered =
  "// TrueOrigin config, GENERATED. Do not edit by hand.\n" +
  "// Regenerate with: node scripts/generate-config.mjs\n" +
  "// Source of truth: VERSION.json (address, chain, relayer URL)\n" +
  "// plus build/ProductRegistry.json (ABI, from `npm run compile`).\n" +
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
    `Wrote config.js: contract ${config.contract}, chain ${config.chainId}, ABI entries ${config.abi.length}.`
  );
}
