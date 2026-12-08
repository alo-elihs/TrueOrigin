// Rebuild vendor/ from node_modules. Run: npm run vendor
// Copies the ethers UMD build and the jsQR UMD build, and bundles
// the qrcode browser build with esbuild, because the qrcode npm
// package ships no browser bundle. No CDN is used at runtime.
// Prints the sha384 SRI hash of each file, which goes on the
// <script> tag in scan.html, producer.html, and makers.html.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { build } from "esbuild";

copyFileSync("node_modules/ethers/dist/ethers.umd.min.js", "vendor/ethers.umd.min.js");
copyFileSync("node_modules/jsqr/dist/jsQR.js", "vendor/jsqr.js");
await build({
  entryPoints: ["node_modules/qrcode/lib/browser.js"],
  bundle: true,
  minify: true,
  format: "iife",
  globalName: "QRCode",
  outfile: "vendor/qrcode.min.js",
});

for (const file of ["vendor/ethers.umd.min.js", "vendor/qrcode.min.js", "vendor/jsqr.js"]) {
  const hash = createHash("sha384").update(readFileSync(file)).digest("base64");
  console.log(file, "sha384-" + hash);
}
