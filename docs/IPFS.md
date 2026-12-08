# TrueOrigin IPFS publishing, v0.8

The birth record JSON is the proof that matches the product hash
stored on chain, but today it only lives in the producer download.
Publishing it to IPFS means any shopper can fetch it by its CID,
without the producer, and the scan page can check the hash against
the chain. The CID is stored on chain as a journey event, so the
scan page finds it without a link.

No account is created by TrueOrigin. The producer supplies their
own free tier key. Nothing is spent.

## Pinata, free tier, exact setup

1. Go to https://app.pinata.cloud and create a free account.
   Free tier: 1 GB storage, enough for birth records, which are
   about 1 KB each.
2. Open API Keys, then New Key. Give it a name, for example
   `trueorigin-producer`. Leave the default permissions.
3. Copy the JWT. It starts with `eyJ`.
4. On the producer page, choose Pinata, paste the JWT in the key
   box, and press Publish record to IPFS. The key is stored only
   in that browser, in localStorage, and is sent only to
   `api.pinata.cloud`. It never goes on chain and never leaves
   the browser except to Pinata.
5. The page shows the CID, for example
   `bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi`,
   and a gateway link. Press Store the CID on chain as a journey
   event to record it on chain, wallet path only, one small
   transaction, test POL gas.

## web3.storage, free tier, exact setup

1. Go to https://web3.storage and create a free account.
2. Create an API token in your account settings.
3. On the producer page, choose web3.storage, paste the token in
   the key box, and press Publish record to IPFS.

## Without a key, the free relayer store, v0.9

With no key set, Publish no longer just blocks. It tries the
free relayer store first, when the relayer URL is set, through
`POST /publish-record` on the live relayer, and `GET
/record/<hash>` serves it back, free, no key, no account. The
record is hosted free on Cloudflare Workers KV. It is NOT IPFS,
and the producer page, the scan page, and the relayer response
all say so plainly. Limits, stated on the page: 100 KB per
record, 1,000 records in the store, and the relayer never deletes
old records by itself, the operator prunes them by hand if the
cap is hit. Concealed codes are never sent to the store, only
the public record with concealed code hashes. A record over
100 KB, or one carrying concealed codes, is refused with a
clear error.

With no key and no relayer URL either, Publish returns
`ipfs-no-key-no-relayer` and the page says so plainly, with the
exact next step above, and the record is kept in the browser
under `trueorigin_ipfs_pending_<timestamp>` until it is
published, and as a downloadable JSON the shopper can fetch
from the site. Nothing is uploaded, nothing is lost, and nothing
is claimed to be on IPFS when it is not.

For a permanent public copy, publish the same record to IPFS
with a free Pinata JWT or web3.storage token, see above. The
relayer store is the free start, IPFS is the permanent copy.

## How a shopper fetches a record

No key is needed to fetch. The scan page tries these public
gateways in turn until one answers:

- https://ipfs.io/ipfs/
- https://dweb.link/ipfs/
- https://w3s.link/ipfs/
- https://gateway.pinata.cloud/ipfs/

It takes the CID from the `?cid=` link parameter, or from a
journey event on chain whose text holds an `ipfs://` CID. It
recomputes the keccak256 hash of the canonical birth record JSON
and compares it with the product hash stored on chain. A match
means the record was not changed after registration. A mismatch
is a warning on the scan page.

## Worldwide scope

TrueOrigin is for the whole world, every country, not only
Nigeria and the UK. IPFS has no country limit: any producer in
any country can publish a birth record, and any shopper in any
country can fetch it from a public gateway. The gateways above
serve every country the same way. Nigeria CAC and UK Companies
House are examples of country registries, not a limit. Where a
country has no free registry API, the check falls back to manual
human review, never to a pass, and never to a rejection just
because of the country. The same applies to GS1, domain,
trademark, and lab checks, and to language, currency, and
timezone in the scan result: the scan page shows dates in plain
ISO form, amounts in the currency the maker states, and verdicts
in English and French, with more languages to follow.

## Code

`core/ipfs.js` holds `publishBirthRecord`, `fetchBirthRecordByCid`,
`isCid`, `gatewayUrl`, and `saveLocalFallback`. It uses `fetch`
only, no SDK. In Node, keys come from `PINATA_JWT` or
`WEB3STORAGE_TOKEN` in the environment. In the browser, keys come
from localStorage, `trueorigin_pinata_jwt` or
`trueorigin_web3storage_token`. Tests in `test/scan-v08.mjs` use a
stub fetch, so no key and no network are needed to test it.

## Free hosting for a start, v0.9

The full free hosting table is in `docs/COSTS.md`, dated
8 December 2026. In short: the site is free on GitHub Pages,
the relayer is free on Cloudflare Workers free tier, the chain
is free on Polygon Amoy testnet, and a birth record is free,
to IPFS with a free key, or to the free relayer store with no
key, or as a downloadable JSON. No part of the start stack
needs a card. What would cost money later, and when, is in
`docs/COSTS.md`: a custom domain, a paid Cloudflare tier past
the free limits, paid IPFS pinning past the free tiers, mainnet
gas, and a contract audit, all only after Abass approves the
exact amount first.

## What is still missing

Storing the CID on chain needs the producer wallet and a little
test POL gas, because `addEvent` is a write. The relayer path
stores the record itself in its free store, v0.9, but it does
not store the CID on chain yet; that is a relayer workstream
item. The v0.8 contract has no dedicated CID field, so the CID
lives in a journey event, not in the product record itself. A
dedicated field is a contract change, for another workstream.
