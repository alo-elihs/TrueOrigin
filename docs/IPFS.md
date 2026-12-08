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

## Without a key, the blocker

With no key set, Publish returns `ipfs-no-key` and the page says
so plainly, with the exact next step above. The record is kept in
the browser under `trueorigin_ipfs_pending_<timestamp>` until it
is published. Nothing is uploaded, nothing is lost.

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

## What is still missing

Storing the CID on chain needs the producer wallet and a little
test POL gas, because `addEvent` is a write. The relayer path
does not store the CID yet; that is a relayer workstream item.
The v0.4 contract has no dedicated CID field, so the CID lives in
a journey event, not in the product record itself. A dedicated
field is a contract change, for another workstream.
