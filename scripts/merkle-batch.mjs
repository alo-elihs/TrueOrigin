// Build a merkle batch for TrueOrigin v0.8: one root for thousands of
// serials, inclusion proved off chain, units claimed on demand with
// claimMerkleUnit. No network, no wallet, no gas: this script only
// computes hashes. Run:
//   node scripts/merkle-batch.mjs --generate --company SUNR --product HONE \
//     --gtin 09506000134352 --batch HON2026A --count 100 \
//     --expiry 1861920000 --maker "Sunrise Bee Farm" --out deployments/merkle-batch.json
// Or read units from a JSON file:
//   node scripts/merkle-batch.mjs --input units.json --out deployments/merkle-batch.json
// Units in the input file: [{ gtin, serial, productHash, batch, expiry }].
// The leaf is keccak256(gtin, serial, productHash, batch, expiry), the
// same as ProductRegistry.merkleLeaf. Pairs are hashed with the smaller
// element first, the same as ProductRegistry.verifyMerkleProof, so a
// proof produced here verifies on chain. When a level has an odd count,
// the last leaf is duplicated, the standard merkle rule.
// The output file holds the root, the batch, the count, and every unit
// with its leaf and proof. Register the root on chain with
// registerMerkleRoot, then claim each unit with claimMerkleUnit when it
// is first scanned or shipped. The maker still signs each unit at claim
// time, so a root alone cannot put a forged unit on chain.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { ethers } from "ethers";
import "../core/identity.js";
import { canonicalBirthJson } from "./canonical.mjs";

const Identity = globalThis.TrueOriginIdentity;

// keccak256 over standard ABI encoding (Solidity abi.encode), not the
// packed encoding. The contract uses abi.encode for productKey,
// birthMessageHash, and merkleLeaf since the self-audit fix, so the
// off chain helper must use the same encoding or the hashes will not
// match on chain. ethers v6 has no solidityKeccak256, so encode first
// with the default AbiCoder, then hash.
function keccakAbi(types, values) {
  return ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(types, values));
}

export function merkleLeaf(gtin, serial, productHash, batch, expiry) {
  return keccakAbi(
    ["string", "string", "bytes32", "string", "uint64"],
    [gtin, serial, productHash, batch, expiry]
  );
}

function hashPair(a, b) {
  const [first, second] = BigInt(a) <= BigInt(b) ? [a, b] : [b, a];
  // Two fixed 32 byte values encode identically under abi.encode and
  // abi.encodePacked, so this hash is the same either way.
  return keccakAbi(["bytes32", "bytes32"], [first, second]);
}

/// @notice Build a sorted pair merkle tree over hex leaves.
///          Returns { root, proofs } where proofs[i] is the proof for
///          leaves[i]. Throws when leaves is empty or has a duplicate.
export function buildMerkleTree(leaves) {
  if (!Array.isArray(leaves) || leaves.length === 0) {
    throw new Error("Merkle tree needs at least one leaf.");
  }
  if (new Set(leaves).size !== leaves.length) {
    throw new Error("Merkle leaves must be unique, a duplicate serial is in this batch.");
  }
  // Track proof elements per original leaf index: each node carries
  // the indexes of the leaves under it, so siblings are recorded for
  // the right leaves as the tree shrinks level by level.
  let nodes = leaves.map((leaf, index) => ({ hash: leaf, indexes: [index] }));
  const finalProofs = leaves.map(() => []);
  while (nodes.length > 1) {
    if (nodes.length % 2 === 1) {
      nodes.push(nodes[nodes.length - 1]);
    }
    const next = [];
    for (let i = 0; i < nodes.length; i += 2) {
      const left = nodes[i];
      const right = nodes[i + 1];
      if (left === right) {
        // Odd level: the last leaf is duplicated, so it proves
        // itself with its own twin, once, not twice.
        for (const index of left.indexes) finalProofs[index].push(left.hash);
        next.push({ hash: hashPair(left.hash, right.hash), indexes: left.indexes });
      } else {
        for (const index of left.indexes) finalProofs[index].push(right.hash);
        for (const index of right.indexes) finalProofs[index].push(left.hash);
        next.push({ hash: hashPair(left.hash, right.hash), indexes: [...left.indexes, ...right.indexes] });
      }
    }
    nodes = next;
  }
  return { root: nodes[0].hash, proofs: finalProofs };
}

/// @notice Verify a proof locally, the same rule as the contract.
export function verifyMerkleProof(root, leaf, proof) {
  let computed = leaf;
  for (const element of proof) {
    computed = hashPair(computed, element);
  }
  return computed === root;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      args[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const isMain = process.argv[1] && process.argv[1].endsWith("merkle-batch.mjs");

if (isMain) {
  let units = [];
  if (args.input) {
    units = JSON.parse(readFileSync(args.input, "utf8"));
    if (!Array.isArray(units) || units.length === 0) {
      console.error("Input file must hold a non empty array of units.");
      process.exit(1);
    }
  } else if (args.generate) {
    const company = String(args.company || "").trim().toUpperCase();
    const product = String(args.product || "").trim().toUpperCase();
    const gtin = String(args.gtin || "").trim();
    const batch = String(args.batch || "").trim();
    const count = parseInt(args.count, 10) || 0;
    const expiry = parseInt(args.expiry, 10) || 0;
    if (!/^[A-Z]{4}$/.test(company) || !/^[A-Z]{4}$/.test(product)) {
      console.error("Generate needs --company and --product, each 4 letters A to Z.");
      process.exit(1);
    }
    if (!/^[0-9]{14}$/.test(gtin) || !batch || count < 1 || expiry <= Math.floor(Date.now() / 1000)) {
      console.error("Generate needs a 14 digit --gtin, a --batch, a --count of at least 1, and a future --expiry unix timestamp.");
      process.exit(1);
    }
    const serials = await Identity.generateWalletSerials(company, product, count);
    const template = {
      gtin,
      name: String(args["product-name"] || product),
      maker: String(args.maker || company),
      makerLocation: String(args["maker-location"] || ""),
      batch,
      produced: String(args.produced || ""),
      expiry: String(args["expiry-text"] || new Date(expiry * 1000).toISOString().slice(0, 10)),
      labResult: String(args["lab-result"] || ""),
      certificates: [],
    };
    units = serials.map((serial) => {
      const json = canonicalBirthJson(template, serial);
      return {
        gtin,
        serial,
        productHash: ethers.keccak256(ethers.toUtf8Bytes(json)),
        batch,
        expiry,
      };
    });
    console.log(`Generated ${units.length} wallet serials for ${company}/${product}, batch ${batch}.`);
  } else {
    console.error("Use --generate with --company, --product, --gtin, --batch, --count, --expiry, or --input <units.json>.");
    process.exit(1);
  }

  const leaves = units.map((u) => merkleLeaf(u.gtin, u.serial, u.productHash, u.batch, u.expiry));
  const { root, proofs } = buildMerkleTree(leaves);
  const batch = units[0].batch;
  if (!units.every((u) => u.batch === batch)) {
    console.error("All units in one merkle batch must share the same batch code.");
    process.exit(1);
  }
  const out = {
    root,
    batch,
    count: units.length,
    units: units.map((u, i) => ({ ...u, leaf: leaves[i], proof: proofs[i] })),
  };
  // Self check every proof before writing anything.
  for (let i = 0; i < units.length; i++) {
    if (!verifyMerkleProof(root, leaves[i], proofs[i])) {
      console.error(`Proof self check failed for unit ${i}, serial ${units[i].serial}.`);
      process.exit(1);
    }
  }
  const outPath = String(args.out || "deployments/merkle-batch.json");
  const target = outPath.startsWith("/")
    ? outPath
    : new URL("../" + outPath.replace(/^\.\//, ""), import.meta.url);
  writeFileSync(target, JSON.stringify(out, null, 2));
  console.log(`Merkle root: ${root}`);
  console.log(`Batch: ${batch}, units: ${units.length}`);
  console.log(`Wrote ${outPath}. Register the root with registerMerkleRoot, then claim units with claimMerkleUnit.`);
}
