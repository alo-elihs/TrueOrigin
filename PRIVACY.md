# TrueOrigin privacy policy

Plain language policy, version v0.8, 8 December 2026. This is not
legal advice. Get a lawyer to review it before any real producer
pilot. If any part of this file conflicts with the law where you are,
the law wins.

## Short version

The scan pages collect nothing about you. There is no account, no
tracking, no advertising, and no analytics on the site. What you
type stays in your browser unless you choose to send it on chain,
and what goes on chain is public forever, so do not put personal
data there.

## What the site collects

Nothing, by design. The scan page, the producer page, and the makers
list run as static pages on GitHub Pages. They do not set cookies,
do not run analytics, and do not send your scans to a TrueOrigin
server. The chain is read through a public Polygon RPC, which sees
the same network request any public RPC sees, and that is outside
TrueOrigin's control.

## What stays in your browser

1. Scans you make are added to a local scan log in your browser, so
   a second check of the same serial shows Amber. That log never
   leaves your device unless the relayer records the scan on chain.
2. Concealed code uses are recorded on your device only, until the
   relayer is live.
3. A fake report you file from the scan page is saved on your device
   as a JSON file. It is not sent anywhere by the page.

## What goes on chain, and why that matters

When a producer registers a batch, the chain stores the GTIN, the
serial, the batch, the expiry, the maker address, the product hash,
the signature, the scan count, and the concealed code state. When a
scan is recorded on chain, the chain stores the scan count and a
coarse region. A chain record is public, permanent, and readable by
anyone in the world. Do not put personal data on chain: no names,
no phone numbers, no email addresses, no home addresses, no
identity document numbers, and no free text notes.

## Scan place: coarse region only, never free text

A scan place must be a coarse region, such as a country, or
"Unknown region" when no region is known. It must never be a
street, a shop name, a free text note, or anything that identifies
a person. The helper is `coarsenScanPlace()` in `core/epcis.js`:
"Paris, France" becomes "France", "Ilorin, Nigeria" becomes
"Nigeria", and anything with no comma becomes "Unknown region".
The v0.4 contract accepts a free text string for the place, so this
rule is a caller rule today, not a contract rule. Callers must pass
only the output of `coarsenScanPlace()`. A future contract version
should enforce it on chain. The same rule applies to journey event
locations: keep them coarse and business level, never personal.

## What the relayer holds

The relayer is built in v0.6 and not deployed yet. When it is
deployed, it will hold:

1. Your email address, used as the producer identifier on the
   wallet free path. It is not published on chain.
2. One custodial test wallet per producer, held server side, which
   registers as the maker and signs its own birth records.
3. Concealed code hashes for batches it registered, so it can check
   a concealed code without the code itself.

The relayer never verifies a maker itself. Verification is human.
The relayer's limits, including its plain text key storage and its
lack of a daily spend cap in v0.6, are documented in
`docs/RELAYER.md` and must be fixed before the relayer handles real
producers.

## Producer and maker data

A maker who registers gives a maker name, and, for verification, a
legal name, a business registration, a GS1 company prefix, a domain,
and a company email. Business and GS1 certificate files are hashed
in the browser. Only the hash goes on chain, never the files. The
evidence pack itself lives with the maker until a reviewer asks for
it. The public makers list shows the maker name, the verification
level, the company prefix, the domain, and the GS1 prefix. Do not
submit personal data that is not needed for verification.

## Your rights

Because the site collects nothing, there is nothing to delete on the
site. Your local scan log can be cleared by clearing your browser
storage for the site. A chain record cannot be deleted or changed.
That is the point of a ledger, and the reason to keep personal data
off it. If you believe a maker record about you is wrong, raise it
through the dispute process in `docs/BLOCKCHAIN.md`, or raise an
issue on the GitHub repo, `alo-elihs/TrueOrigin`.
