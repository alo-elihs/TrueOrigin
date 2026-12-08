# TrueOrigin terms of use

Plain language terms, version v0.8, 8 December 2026. This is not legal
advice. Get a lawyer to review these terms before any real producer
pilot. If any part of this file conflicts with the law where you are,
the law wins.

## What TrueOrigin is

TrueOrigin is an open source prototype that gives a single product a
unique serial and lets a shopper check that serial against a public
record. It is built to make a copied code detectable, not to
eliminate counterfeiting. A ledger cannot prove the first entry was
true. It proves the entry was not changed after it was written, and
who signed it.

## Testnet only, unaudited, no warranty

The live contract, `ProductRegistry` v0.4 at
`0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7`, runs on the Polygon
Amoy testnet only, chain id 80002. It is not audited. It is not
deployed to mainnet. Do not use it with real money, real products,
or real safety claims until it has been reviewed and Abass approves
a mainnet step. Testnet records have no value and can be reset.

TrueOrigin is provided as is, with no warranty of any kind. The
code is Apache 2.0, see `LICENSE`. The makers, labs, and reviewers
named in a record are responsible for their own claims. A Green
verdict means the serial, the signatures, and the scan history
checked out on the day of the scan. It does not mean the product is
safe to eat, safe to drink, genuine in every respect, or legal to
sell where you are. Check the product, the seller, and the law
yourself.

## Who is responsible for what

1. The maker is responsible for the product, the record they write,
   the lab result they attach, and every claim on the pack. TrueOrigin
   does not check that a jar of honey is honey.
2. The lab or certifier is responsible for the result they sign.
3. The reviewer who verifies a maker is responsible for the check
   they did. Verification is human at first, and a determined scammer
   with fake papers could still pass a first check.
4. TrueOrigin is responsible for showing the record, the signatures,
   and the scan history plainly, and for saying plainly when it
   cannot reach the chain or cannot verify a record.

## What you must not do

1. Do not register a product you did not make, or a company you do
   not represent. A false prefix claim can be disputed, and an
   upheld dispute deactivates the maker and their products.
2. Do not put personal data on chain. Anything written to the chain
   is public forever and cannot be taken back. That includes names,
   phone numbers, email addresses, home addresses, and identity
   document numbers. Only hashes and coarse regions go on chain.
   See `PRIVACY.md`.
3. Do not write a free text scan place on chain. A scan place is a
   coarse region only, such as a country, never a street, a shop
   name, or a note about a person. See `docs/BLOCKCHAIN.md`.
4. Do not use TrueOrigin to make a medical, safety, or legal claim
   it cannot support. It is not a food safety certificate, a drug
   approval, or a customs document.
5. Do not present an EPCIS export as EU Digital Product Passport
   compliance. Food is excluded from the EU Digital Product
   Passport under ESPR Regulation (EU) 2024/1781, Article 1(2),
   so there is no DPP to comply with for food. The EPCIS export in
   `core/epcis.js` is a voluntary journey record, not a compliance
   document. See `docs/PROPOSAL.md`.

## Scans and reports

Anyone may scan, free, with no account and no wallet. A scan is
recorded in your own browser first. When the relayer is live, a scan
may also be recorded on chain, with a coarse region only. A shopper
may report a fake from the scan page. A report is saved on the
shopper's own device as JSON. A proven fake leads to the maker being
deactivated and their products showing Red.

## Changes and contact

These terms may change as the system changes. The version in this
repo is the current one. The project is run by Abass, founder of
Veasible, as an open source project. There is no company help desk
yet. Raise an issue on the GitHub repo, `alo-elihs/TrueOrigin`.
