// Compile contracts/ProductRegistry.sol, contracts/ProductRegistryViews.sol,
// and contracts/TrueOriginDirectory.sol with solc-js.
// Writes build/ProductRegistry.json, build/ProductRegistryViews.json, and
// build/TrueOriginDirectory.json with the ABI and the bytecode.
// No Hardhat, no Foundry, no network call. Run: npm run compile
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import solc from "solc";

const sources = {
  "ProductRegistry.sol": readFileSync(
    new URL("../contracts/ProductRegistry.sol", import.meta.url),
    "utf8"
  ),
  "ProductRegistryViews.sol": readFileSync(
    new URL("../contracts/ProductRegistryViews.sol", import.meta.url),
    "utf8"
  ),
  "TrueOriginDirectory.sol": readFileSync(
    new URL("../contracts/TrueOriginDirectory.sol", import.meta.url),
    "utf8"
  ),
};

const input = {
  language: "Solidity",
  sources: Object.fromEntries(
    Object.entries(sources).map(([name, content]) => [name, { content }])
  ),
  settings: {
    /* v0.8: pin the EVM version to Shanghai. solc 0.8.39 defaults to a
       newer EVM and viaIR then emits Cancun opcodes (MCOPY) that the
       local ganache chain does not know, so the suite would fail with
       an invalid opcode. Shanghai bytecode runs on Amoy too, which
       supports Cancun as a superset, so this costs nothing on chain. */
    evmVersion: "shanghai",
    /* v0.4: runs 1 optimises for code size. At runs 200 the contract is over the 24KB Spurious Dragon limit and may not deploy. */
    optimizer: { enabled: true, runs: 1 },
    viaIR: true,
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));
const errors = (output.errors || []).filter((e) => e.severity === "error");
const warnings = (output.errors || []).filter((e) => e.severity === "warning");
for (const w of warnings) console.log("warning:", w.formattedMessage);
if (errors.length > 0) {
  for (const e of errors) console.error(e.formattedMessage);
  process.exit(1);
}

mkdirSync(new URL("../build", import.meta.url), { recursive: true });
for (const [file, contractName] of [
  ["ProductRegistry.sol", "ProductRegistry"],
  ["ProductRegistryViews.sol", "ProductRegistryViews"],
  ["TrueOriginDirectory.sol", "TrueOriginDirectory"],
]) {
  const contract = output.contracts[file][contractName];
  writeFileSync(
    new URL(`../build/${contractName}.json`, import.meta.url),
    JSON.stringify(
      {
        contractName,
        abi: contract.abi,
        bytecode: "0x" + contract.evm.bytecode.object,
      },
      null,
      2
    )
  );
  console.log(`Compiled ${contractName}`);
  console.log("ABI entries:", contract.abi.length);
  console.log("Bytecode bytes:", contract.evm.bytecode.object.length / 2);
}
