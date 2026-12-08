# TrueOrigin vendored libraries, v0.8

No CDN is used at runtime. The pages load ethers, qrcode, and
jsQR from `vendor/`, each with a sha384 SRI hash on the script tag.

| File | Source | Purpose |
|---|---|---|
| `vendor/ethers.umd.min.js` | `node_modules/ethers/dist/ethers.umd.min.js`, ethers 6.17.0 | Chain reads and wallet signing |
| `vendor/qrcode.min.js` | Bundled from `node_modules/qrcode/lib/browser.js`, qrcode 1.5.3, with esbuild | Render the public QR on labels |
| `vendor/jsqr.js` | `node_modules/jsqr/dist/jsQR.js`, jsQR 1.4.0 | Camera QR decoding fallback, so scanning works on iPhone Safari, which has no BarcodeDetector |

## Rebuild

```sh
npm install
npm run vendor
```

`scripts/vendor.mjs` copies the ethers and jsQR builds and bundles
the qrcode browser build, then prints the sha384 SRI hash of each
file. Copy the new hashes onto the script tags in `scan.html`,
`producer.html`, and `makers.html` when a library version changes.

## Why not a CDN

A CDN is a single point of failure and a supply chain risk: if
the CDN is down, or the file changes, the scan page stops working
or runs code nobody reviewed. Vendored files are reviewed once,
hashed, and served with the site from GitHub Pages. The cost is
about 800 KB of static files, which GitHub Pages serves free.

## CDN fallback, only when a vendored file is missing

The pages load the vendored files first. If a vendored file
fails to load, for example before it is uploaded, the page loads
the same file from the CDN instead, with the same SRI hash, so
the page keeps working. The fallback files are byte identical
to the vendored files, which is why the hashes match. The
fallback is in a small inline script, `window.__trueoriginFallback`,
on `scan.html`, `producer.html`, and `makers.html`. It covers
ethers and jsQR. The qrcode bundle has no CDN build, so it has
no fallback, but it is small enough to publish directly.
