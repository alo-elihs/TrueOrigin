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

Any producer can register as a maker, and create a birth record. A maker signs the record with a digital key. Owner verified makers are shown as Verified, self registered makers are shown as Open. A lab signs its test result. A regulator can sign a certificate. The ledger proves the record was not changed after it was written. The signatures prove who vouched for it. The public scan log proves if the code has been seen before, where, and how many times.

Anyone can read it. Anyone can scan it free, with no app, no account, no token and no wallet. Anyone can build on it, because the code is open source and the data uses open standards.

## What this repo contains

1. `index.html` is the landing page and the start of the demo.
2. `scan.html` is the scan page. Paste a GS1 Digital Link or a serial and see the verdict in one screen.
3. `producer.html` is the producer tool, live. Connect a wallet, register as a maker, register a real batch on chain, and print QR labels.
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

1. `HON2026A001` is a honey jar that has never been scanned. Expect Green in Test mode. It was registered on the v0.2 contract, not on the v0.4 contract, so Live mode shows Not registered. Use a v0.4 live serial from the producer tool to see a live Green.
2. `HON2026A002` is a honey jar that has been scanned before in Paris and London. Scan it again and expect Amber, with the earlier scans shown. Demo only, not on chain.
3. `HON2026A003` is a honey jar whose concealed code was already used in New York. Expect Red. Demo only, not on chain.
4. `OLV2026B001` is an olive oil bottle that has never been scanned. Expect Green in Test mode. It was registered on the v0.2 contract, not on the v0.4 contract, so Live mode shows Not registered.
5. `OLV2026B002` is an olive oil bottle that was deactivated after a recall. Expect Red. Demo only, not on chain.

Full GS1 Digital Links also work. Try `https://id.gs1.org/01/09506000134352/21/HON2026A001`

## v0.4 verified maker system, deployed live

In v0.3 any producer could self register, so a scammer could
register first with a real company name and GTIN and generate
serials for fake products. The chain proves who signed a record,
not that the signer is the real company. v0.4 adds verification
before trust: four levels, 0 Unverified, 1 Pending, 2 Verified,
3 Certified. A full Green is only for Verified or Certified
makers. An Unverified maker gets Amber, never Green, even when
the chain record checks out. A maker claims a company prefix with
domain and GS1 proof, a duplicate claim is rejected, and a real
company can file a dispute, which the owner resolves by moving
the prefix and deactivating the squatter and their products.

The producer page has a Verify my company flow: legal name,
business registration, GS1 company prefix, domain, and a company
email from that domain, plus business and GS1 certificate files,
hashed in the browser. Only the hash goes on chain, never the
files. The scan page shows the verification level, the GS1
company prefix, and the domain on every result, with a link to
the public verified makers list on `makers.html`, and a Report a
fake form that saves a report on your device as JSON. Verification
is human at first. A determined scammer with fake papers could
still pass a first check. The blockchain proves a record was not
changed after it was written. Verification proves who made it.

The v0.4 contract is deployed live on Amoy. The live contract is v0.4. The on chain verification test, `node scripts/register-verify-test.mjs`, is BLOCKED on test POL: after the v0.4 deploy the deployer holds 0.0407 test POL, and the test needs 0.4 test POL to fund two fresh makers with 0.2 each. It was run and failed at the first funding step with insufficient funds, nothing was spent. Get more free test POL from the Polygon faucet first, then run the test. See
`docs/BLOCKCHAIN.md` for the full model, the evidence required
for each level, the prefix claim and dispute process, and the
scan verdict table by level.

## Live on Polygon Amoy, v0.4

The v0.4 contract is deployed on the Polygon Amoy testnet, chain id 80002. This is live, not demo: producers register real batches on chain, and shoppers scan them live.

1. Contract `ProductRegistry` v0.4 at `0x98d1A32A550dFA85584F537dF4b60a1bB88c01d9`, explorer `https://amoy.polygonscan.com/address/0x98d1A32A550dFA85584F537dF4b60a1bB88c01d9`. Deploy tx `0x99e627fe22a8b95e2139ccfe6c83d7fba8eb96c7634ff3f44508d5719629efe5`, block 54910329. Previous v0.3 contract was `0xf85a2cd23950A0E6aedf310Ffb88cbf9110966b5`.
2. Maker and deployer is `0x359AB59569B50AA28346D5404CeeAfDF4B626c87`.
3. Live test: an open maker registered on chain, then batch registered 3 units in one transaction, block 54908911, tx `0xc43fe1c8ca0e0b0cdd4058085fd2b64e3e345f0643d04ccaf55ac81046b2a15a`, serials TESTHONEJDRT3H3WFVT5G50C, TESTHONEA2CRS4WGZTC3LOOP, TESTHONE7AP81ME13HMXRDYN, all verified on chain.
4. The scan page is Live by default. It reads the chain first, with free view calls, no wallet and no gas. It uses ethers.js from a CDN and the public RPC `https://polygon-amoy-bor-rpc.publicnode.com`, with `https://rpc-amoy.polygon.technology` as backup.
5. For each serial the page first checks the wallet style checksum, then calls `isSerialUsed`, `getProduct`, `getEvents` and `verifyProduct` on chain. An unknown serial shows Not registered on TrueOrigin, Red. Test mode is demo data only, clearly marked, with a toggle. The scan page does not record scans on chain. That still needs a gas paying relayer.
6. The producer tool is live too. Connect a wallet, register as a maker with `registerMaker`, generate wallet style serials, sign each birth record, and register up to 20 units in one `registerBatch` transaction. The contract source is in `contracts/ProductRegistry.sol`, the ABI is in `build/ProductRegistry.json`, and the full chain doc is in `docs/BLOCKCHAIN.md`.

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
