// Compile contracts/ProductRegistry.sol with solc-js.
// Writes build/ProductRegistry.json with the ABI and the bytecode.
// No Hardhat, no Foundry, no network call. Run: npm run compile
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import solc from "solc";

const source = readFileSync(
  new URL("../contracts/ProductRegistry.sol", import.meta.url),
  "utf8"
);

const input = {
  language: "Solidity",
  sources: { "ProductRegistry.sol": { content: source } },
  settings: {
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

const contract = output.contracts["ProductRegistry.sol"].ProductRegistry;
mkdirSync(new URL("../build", import.meta.url), { recursive: true });
writeFileSync(
  new URL("../build/ProductRegistry.json", import.meta.url),
  JSON.stringify(
    {
      contractName: "ProductRegistry",
      abi: contract.abi,
      bytecode: "0x" + contract.evm.bytecode.object,
    },
    null,
    2
  )
);
console.log("Compiled ProductRegistry.sol");
console.log("ABI entries:", contract.abi.length);
console.log("Bytecode bytes:", contract.evm.bytecode.object.length / 2);
