// Export one product as an EPCIS 2.0 JSON document.
// Usage:
//   node scripts/export-epcis.mjs [product-index-or-serial] [--out file.json]
// No argument exports the first demo product (honey). Pass 1 for the
// second product (olive oil), or a serial such as HON2026A001.
// The input is data/examples.json, demo data only. For a real product,
// pass a producer JSON file with --file <path> instead.
// This writes a file, it never writes to the chain.
import { readFileSync, writeFileSync } from "node:fs";
import { buildEpcisDocument, validateEpcisDocument } from "../core/epcis.js";

const args = process.argv.slice(2);
let file = "data/examples.json";
let out = null;
let selector = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--file") file = args[++i];
  else if (args[i] === "--out") out = args[++i];
  else if (!selector) selector = args[i];
  else throw new Error("Unexpected argument: " + args[i]);
}

const data = JSON.parse(readFileSync(new URL("../" + file, import.meta.url), "utf8"));
let product = null;
if (selector === null || selector === undefined) {
  product = data.products[0];
} else if (/^\d+$/.test(selector)) {
  product = data.products[Number(selector)];
} else {
  product = data.products.find((p) =>
    (p.serials || []).some((s) => (s.serial || s) === selector)
  );
}
if (!product) {
  console.error("No product matches: " + selector);
  process.exit(1);
}

const doc = buildEpcisDocument(product);
const errors = validateEpcisDocument(doc);
if (errors.length) {
  console.error("EPCIS document failed validation:", errors.join("; "));
  process.exit(1);
}
const json = JSON.stringify(doc, null, 2);
if (out) {
  writeFileSync(out, json + "\n");
  console.log(`Wrote ${out}: ${doc.epcisBody.eventList.length} events for ${product.name}.`);
} else {
  console.log(json);
}
