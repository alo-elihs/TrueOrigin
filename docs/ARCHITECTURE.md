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
4. Serials are wallet style in v0.2, like a wallet address. Each serial
   is one string, 24 characters, no separators in storage. The producer
   tool generates them with `generateWalletSerials` in `core/identity.js`.
   The full spec is in the section below.
5. For producers without a GS1 prefix, the architecture allows a free standards shaped fallback identifier in the same pattern, so cost is not a gate. That fallback is built in v0.8-verify, in `verification/checks.mjs`: a deterministic 14 digit GTIN starting 02, in the GS1 restricted circulation range, derived from the company name, business number, and country, with a real GS1 check digit. The scan says "Verified via TrueOrigin free ID, not GS1".

## Wallet style serials, v0.2

A serial is built so it can never run out, and so it can be checked
locally, before any ledger lookup, the way a wallet address carries
its own checksum.

1. Company prefix, 4 letters, fixed per company, assigned at maker
   onboarding, never changes. Example: SUNR for Sunrise Bee Farm,
   ATLS for Atlas Grove Press.
2. Product prefix, 4 letters, fixed per product, tied to the GTIN.
   Example: HONE for honey, OLIV for olive oil.
3. Random part, 12 characters, picked with crypto random values from
   the full alphanumeric set, A to Z plus 0 to 9, 36 characters. The
   set uses every letter and every digit, so the space is as large as
   it can be for 12 characters. The prefixes are plain letters A to
   Z.
4. Checksum, 4 characters, derived from the SHA 256 hash of company
   prefix plus product prefix plus random part. The first 4 bytes of
   the hash are mapped into the same 36 character alphanumeric set.
   A typo, or a forged random part, fails the checksum.

Full structure: 4 company plus 4 product plus 12 random plus 4
checksum, 24 characters in total.

Any finite serial space can in theory run out, but this one will
not run out in practice, the same way wallet addresses are finite
but never run out in practice. The random part alone gives 36 to
the power 12 combinations, which is 4738381338321616896, about
4.7 quintillion, per company plus product prefix, about 4 times
larger than the old 32 character set. A new company prefix, or a
new product prefix, opens a fresh space of the same size, and the
random part can be extended to 16 characters later if ever needed,
which would give 36 to the power 16 combinations. The checksum
gives 36 to the power 4, or 1,679,616, possible values, so a random
forgery passes the checksum with odds of about 1 in 1,679,616, and
a single changed character fails the checksum unless the changed
serial happens to land on the same checksum.

Worked example 1, honey. Serial SUNRHONELNE9GHGZMTAGR3N2. Company
SUNR, product HONE, random LNE9GHGZMTAG, checksum R3N2. The
checksum is the SHA 256 hash of SUNRHONELNE9GHGZMTAG, first 4 bytes
mapped into the alphanumeric set. Change one character in the
random part and the checksum no longer matches.

Worked example 2, olive oil. Serial ATLSOLIVBX21TQ998ZA5BYQA.
Company ATLS, product OLIV, random BX21TQ998ZA5, checksum BYQA.
Same rule, same check, different company and product, so the two
serials can never collide.

Old demo serials such as HON2026A001 still work as legacy serials.
They have no checksum, so they parse as legacy and verify by ledger
lookup only, not by checksum. New serials from the producer tool
are wallet style. The contract accepts serial strings up to 32
characters, stores the keccak256 hash of the full serial, and
rejects a duplicate serial, so a collision can never be registered
twice. The contract does not recompute the checksum. The off chain
registration flow checks the checksum first, in the producer tool
and in `scripts/register-demo.mjs`, before any transaction is sent.

## Two codes

A public QR alone is not proof, because a plain QR can be photocopied perfectly.

1. Public QR on the outside. It shows origin, journey, batch, expiry, lab results and certificates. Anyone can read it.
2. Concealed code inside the pack. It is hidden until the pack is opened. It can be used only once. The first check is recorded. A second check is flagged as already used. v0.9 covers 16 pack types, in `core/identity.js`, each with a public QR placement, a concealed location, a factory instruction, and a shopper instruction, and an unknown pack type is rejected, never silently treated as a box. Loose and bulk products have no pack, so the code lives on the sales receipt or weigh label at the point of sale.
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

Done in v0.2: wallet style serials with a checksum, and the
ProductRegistry contract on Polygon Amoy, which verifies maker
signatures on chain and holds the public scan count. Still to do:

1. Lab and regulator signing keys, alongside the maker key the contract already checks.
2. A full concealed code flow, with a code printed inside the pack and a first use record on a public ledger.
3. A public scan log, so a scan count is global, not local to one browser.
4. A free fallback identifier for producers without a GS1 prefix.
5. A producer export in EPCIS 2.0 format, built in v0.8 in `core/epcis.js` (`node scripts/export-epcis.mjs`), and a recall tool that deactivates a batch at once.
6. A neutral foundation and open governance, so no single company owns the network.
