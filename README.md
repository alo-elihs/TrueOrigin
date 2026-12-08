# TrueOrigin

TrueOrigin is an open public system that gives every single product its own unique identity, and lets any shopper check in one second if that exact item is real, where it came from, and if its code has been used before.

Fake food, fake drugs, fake drinks, fake seeds and fake luxury goods are a global problem. Shoppers have no fast way to know if what is in their hand is real. TrueOrigin fixes that with a simple scan.

TrueOrigin works worldwide, in every country. It uses GS1, the global system for product identity. A maker in any country can register a product and a shopper in any other country can scan it. There is no country limit. The demo honey starts in Nigeria and is sold in London. The demo olive oil starts in Morocco. A product from any other country would work the same way.

## The idea in plain language

A normal barcode cannot prove a product is real. Every bottle of the same drink shares the same barcode, so a faker can copy it.

TrueOrigin gives each unit a unique serial number at the factory, printed as a QR code using the GS1 Digital Link standard. That serial is the fingerprint for that one unit only. No two units share it.

Each unit has two codes.

1. The public QR on the outside shows origin, journey, batch, expiry, lab results and certificates.
2. The concealed code inside the pack is hidden until the pack is opened. It can be used only once. The first time it is checked it is recorded on a public ledger. If anyone tries to use it again, the system flags it as already used.

Only verified makers can create a birth record. A maker signs the record with a digital key. A lab signs its test result. A regulator can sign a certificate. The ledger proves the record was not changed after it was written. The signatures prove who vouched for it. The public scan log proves if the code has been seen before, where, and how many times.

Anyone can read it. Anyone can scan it free, with no app, no account, no token and no wallet. Anyone can build on it, because the code is open source and the data uses open standards.

## What this repo contains

1. `index.html` is the landing page and the start of the demo.
2. `scan.html` is the scan page. Paste a GS1 Digital Link or a serial and see the verdict in one screen.
3. `producer.html` is the producer tool. Register a batch and print QR labels with only a phone and a printer.
4. `verify.js`, `core/identity.js` and `core/ledger.js` are the core logic. Identity parsing, serial generation, hashing, and a simple hash chained demo ledger in local storage.
5. `data/examples.json` holds two sample products, honey and olive oil, with full birth records, journey events, and sample serials that work in the demo.
6. `docs/ARCHITECTURE.md` explains how the system works.
7. `docs/PROPOSAL.md` is the complete proposal, with the fixes for copied codes, fake first entry, cost, governance, standards, business model, roadmap and risks.

## How it works in the demo

1. Open `index.html` in a browser.
2. Try a demo serial from the landing page.
3. The scan page shows three answers. What is this. Where did it come from. Has this code been used before.
4. Green means first use and signatures check out.
5. Amber means the code has been scanned before, with time and place shown, so the shopper can judge.
6. Red means the concealed code was already used, the serial was deactivated, or the signatures do not match.
7. Every scan you make is added to the local scan log, so you can see a copied code being flagged.

## Demo serials

Use these serials in the scan page. They are also in `data/examples.json`.

1. `HON2026A001` is a honey jar that has never been scanned. Expect Green.
2. `HON2026A002` is a honey jar that has been scanned before in Paris and London. Scan it again and expect Amber, with the earlier scans shown.
3. `HON2026A003` is a honey jar whose concealed code was already used in New York. Expect Red.
4. `OLV2026B001` is an olive oil bottle that has never been scanned. Expect Green.
5. `OLV2026B002` is an olive oil bottle that was deactivated after a recall. Expect Red.

Full GS1 Digital Links also work. Try `https://id.gs1.org/01/09506000134352/21/HON2026A001`

## How to run locally

No build step. No server cost. No backend.

1. Clone the repo.
2. Open the folder in a browser using a local static server, so the example data file can load. Any free static server will work. Then open the local address it shows in a browser.
3. Or open `index.html` directly in a browser. The demo serials still work, because the core demo data is also built into the page logic as a fallback.

## How to deploy free on GitHub Pages

1. Create a new public repo on GitHub named `trueorigin`.
2. Push this code to the main branch.
3. In the repo, open Settings, then Pages.
4. Set Source to Deploy from a branch, Branch to main, Folder to root.
5. Save. GitHub will publish the site at no cost.
6. This repo also includes `.github/workflows/pages.yml`, which deploys the same static site with GitHub Actions when you push to main.

## How to contribute

See `CONTRIBUTING.md`. Makers, labs, regulators, developers and researchers can all add to TrueOrigin. The model is Linux style. Open code, neutral governance, signed attestations, and no single company owning the network.

## Standards used

1. GS1 Digital Link for identity, GTIN plus serial.
2. GS1 EPCIS 2.0 for journey events, what, when, where and why.
3. W3C Verifiable Credentials for signed attestations.
4. SHA 256 hashing, with a hash chain for tamper evidence.

## Honest limits

A ledger cannot prove the first entry was true. TrueOrigin makes a lie harder to hide, with verified makers, multiple signatures, and a public scan log. It does not claim to eliminate counterfeiting. It claims to make a copied code detectable, a fake first entry visible, and a genuine product easy to prove.

## License

Apache 2.0. See `LICENSE`.
