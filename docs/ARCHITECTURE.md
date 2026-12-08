# TrueOrigin architecture v0.1

TrueOrigin is a static web app. No backend, no server cost, no build step. It runs free on GitHub Pages. It proves the idea with real logic in the browser, and it is designed so the same identity and the same records can move to a real public ledger later.

## Design goals

1. Simple for the shopper. One scan, one screen, three answers.
2. Simple for the producer. A phone and a printer is enough to start.
3. Open for everyone. Open source code, open standards, free scan, free read.
4. Honest about trust. A ledger cannot prove a first entry was true. TrueOrigin makes a lie harder to hide, it does not claim to eliminate it.
5. Portable by design. Data can leave the platform and stay checkable.

## Identity

Each unit has its own unique identity.

1. The identity is a GS1 Digital Link. It is a web link in the form id.gs1.org with GTIN and serial. Example: id.gs1.org, 01, GTIN, 21, serial.
2. GTIN identifies the product type. Serial identifies the single unit. No two units share a serial.
3. The GTIN is 14 digits, with a check digit. The code in `core/identity.js` checks the check digit before it trusts a link.
4. Serials are generated with crypto random values in the browser. In the producer tool, a batch gets 10 unique serials by default.
5. For producers without a GS1 prefix, the architecture allows a free standards shaped fallback identifier in the same pattern, so cost is not a gate. That fallback is not in v0.1, it is a planned addition.

## Two codes

A public QR alone is not proof, because a plain QR can be photocopied perfectly.

1. Public QR on the outside. It shows origin, journey, batch, expiry, lab results and certificates. Anyone can read it.
2. Concealed code inside the pack. It is hidden until the pack is opened. It can be used only once. The first check is recorded. A second check is flagged as already used.
3. In v0.1, the concealed code is modelled in the demo data, with serial HON2026A003 already used. The producer tool notes that a real concealed code would be printed inside the pack, under a seal. The full concealed code flow is a planned addition for v0.2.

## Ledger

The ledger in v0.1 is a demo ledger in local storage. It shows the logic, it is not a production ledger.

1. A birth record holds maker, product, batch, produced date, expiry, lab result, certificates, and journey events.
2. The record is hashed with SHA 256, using Web Crypto in the browser.
3. Each new record links to the hash before it, forming a hash chain. If a record in the chain is changed, the link breaks.
4. The full data stays off chain, in portable JSON. Only the hash and the signature would go on chain in a real launch.
5. Scans are logged with count, time and approximate place. The scan page shows that log, so a copied code cannot fake a clean history.
6. A serial can be deactivated, for a recall or a reported theft. A deactivated serial shows Red at once.

Files:

1. `core/identity.js` parses GS1 Digital Links, validates GTIN, generates serials, hashes records, and builds birth records.
2. `core/ledger.js` loads, saves, adds records and scans, exports JSON, and checks the hash chain.
3. `verify.js` holds the demo data, finds a product by serial, and decides the verdict: Green, Amber or Red.
4. `data/examples.json` holds the same demo data as a file, for producers and developers to inspect and reuse.

## Verdict logic

Green means first use and signatures check out. The serial has no earlier scans in the demo records, the concealed code has not been used, and the serial is not deactivated.

Amber means the code has been scanned before. The page shows how many times, when the first scan happened, and where. If the code has been seen in more than one place, the page says so, because that is a warning sign for a copied code.

Red means the concealed code was already used, the serial was deactivated, the signatures do not match, or the serial was not found. A serial that was never registered by a verified maker must not be trusted.

## Scan flow

1. The shopper enters a serial or a GS1 Digital Link in `scan.html`, or taps a demo serial on the landing page.
2. `core/identity.js` parses the link and checks the GTIN.
3. `verify.js` finds the product, checks the demo records and the local scan log, and returns a verdict.
4. The scan is added to the local scan log, so a second check of the same serial will show Amber.
5. The page shows what it is, where it came from, and if the code has been used before, in one screen.

## Producer flow

1. The producer opens `producer.html` and fills in maker, product, batch, produced date, expiry and lab result.
2. The tool checks the GTIN, generates unique serials, builds a birth record, hashes it, and adds it to the local ledger.
3. The tool prints QR labels, one per unit, each with a GS1 Digital Link.
4. The producer can print the labels and download the record as JSON.

## Standards

1. GS1 Digital Link for identity, GTIN plus serial.
2. GS1 EPCIS 2.0 for journey events, what, when, where and why.
3. W3C Verifiable Credentials for signed attestations, in the real launch.
4. SHA 256 hashing, with a hash chain for tamper evidence.

## Security notes

1. Signatures in v0.1 are placeholders in the demo data. The demo says signatures check out when the record is from the demo set. Real signing with maker, lab and regulator keys is a planned addition.
2. Local storage is per browser. It proves the logic, it does not prove a global scan count. A real launch needs a public scan log that all shoppers can read.
3. Do not put private keys, passwords, or personal data in a record. A birth record is public by design.
4. A QR code on the outside can always be copied. The protection comes from the serial, the scan log, and the concealed single use code together, not from the QR alone.

## What v0.2 should add

1. Real signature creation and checking, with maker, lab and regulator keys.
2. A full concealed code flow, with a code printed inside the pack and a first use record on a public ledger.
3. A public scan log, so a scan count is global, not local to one browser.
4. A free fallback identifier for producers without a GS1 prefix.
5. A producer export in EPCIS 2.0 format, and a recall tool that deactivates a batch at once.
6. A neutral foundation and open governance, so no single company owns the network.
