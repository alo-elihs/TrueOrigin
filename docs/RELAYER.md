# TrueOrigin relayer, v0.8, free tier gas payer

The relayer fixes the v0.5 limit: producer registration needed
MetaMask and test POL, and a concealed code use was recorded on
the shopper device only, not on chain, so another shopper
elsewhere could not see that use. With the relayer, a producer
registers with no wallet and no gas, and a concealed use is
recorded on chain, so any other shopper sees Already used.

No contract change was needed for v0.6, and none for v0.8. The
v0.4 contract already has `registerMaker`, `registerBatch`,
`recordScan`, and the concealed used flag. The live contract
stays v0.4 at `0x98d1A32A550dFA85584F537dF4b60a1bB88c01d9` on
Polygon Amoy, chain id 80002.

## Verification is not lowered

Read this first. The wallet free path is convenience only. It
must not lower verification, and it does not.

- The v0.4 verified maker system is unchanged. A company
  prefix is tied to a GS1 company prefix, a company domain, and
  a business registration, checked by a human reviewer. Levels
  stay Unverified, Pending, Verified, Certified.
- The relayer checks `makerVerificationLevel` before it
  registers a batch. A Live batch needs a Verified or Certified
  maker, level 2 or 3. A batch from an Unverified or Pending
  maker is rejected for Live use, error `maker-not-verified`,
  with a plain message telling the producer to submit
  verification evidence and wait for human review. Test mode
  exists so a producer can try the flow, but a test batch is
  marked test only and its products show Amber, never Green.
- A Live batch also needs the company prefix to be owned by
  that maker on chain, checked with `getPrefixOwner`. A prefix
  owned by another maker is rejected, error
  `prefix-already-claimed`. A prefix never claimed is rejected
  for Live use, error `prefix-not-claimed`: claim it first with
  `POST /claim-prefix`, with domain and GS1 proof hashes.
- A scammer who registers first with a real company name gets
  an Unverified maker account and nothing more. No Live batch,
  no Green, no prefix, until a human reviewer checks business
  registration, GS1 certificate, and domain. The relayer never
  verifies a maker itself. Only the owner calls `verifyMaker`
  or `certifyMaker`, after human review.
- The dispute process still works through the relayer. The
  real company files a dispute with `POST /dispute-prefix`,
  with a hash of trademark and GS1 proof. Resolving a dispute
  is owner only, on chain, with `disputePrefix`. An upheld
  dispute moves the prefix to the claimant and deactivates the
  squatter maker and every product they registered, so their
  scans show Red, Maker deactivated after a claim.
- Unverified makers get Amber in Live mode, never a full
  Green, even through the relayer. That gate lives in the
  scan page and in the contract record
  (`productVerificationLevel`), not in the relayer, so no
  relayer bug can turn an Unverified product Green. The relayer
  carries the same rule as a single pure function,
  `productVerdict` in `relayer/handler.mjs`, pinned by tests:
  Green needs all three, a Verified or Certified maker, Live
  mode, and the company prefix owned by that maker. Anything
  else is Amber, and a deactivated maker is Red.

## Signed challenge auth, v0.8

An email address alone proves nothing, so in v0.8 it no longer
authorises a write. Every write after maker creation needs a
signed challenge from the producer wallet bound to that email.
Anyone who only knows a producer email cannot register batches
as that producer, submit verification, claim a prefix, or file
a dispute as them.

The producer wallet is a wallet the producer controls, not the
custodial producer wallet, which the producer never holds and
which never signs challenges. Signing a message costs no gas,
so a producer with any wallet can do this with no funds.

The flow, exact steps:

1. Bind the wallet. At `POST /register-maker`, include
   `authAddress` and `authSignature`, where `authSignature` is
   the wallet signing this exact bind message:
   ```
   TrueOrigin relayer: bind producer wallet
   email: <producer email, lowercase>
   address: <wallet address, lowercase>
   ```
   The relayer recovers the signer and checks it equals
   `authAddress`. A wrong signature is 400
   `auth-invalid-signature`, and no maker is created.
   A producer created without a wallet can bind one later
   with `POST /bind-auth`, same fields, same message.
2. Get a challenge. `POST /auth-challenge` with `{ email }`.
   It returns `{ nonce, message, expiresAt, authAddress,
   ttlSeconds: 600 }`. The message is:
   ```
   TrueOrigin relayer auth
   email: <producer email, lowercase>
   nonce: <32 hex characters>
   expires: <ISO date>
   ```
   A challenge lives 10 minutes, is single use, and issuing a
   new one invalidates the previous one. Unknown email is 404
   `maker-not-found`. A producer with no wallet bound is 409
   `auth-not-configured`.
3. Sign the challenge message with the bound wallet, and send
   the write with `{ auth: { nonce, signature } }` in the JSON
   body. The relayer checks the nonce is the live one, not
   expired, and that the signature recovers to the bound
   address, then deletes the nonce, so a replayed signature
   fails with 401 `auth-invalid-nonce`. A missing signature is
   401 `auth-missing`, a wrong wallet is 401
   `auth-invalid-signature`, an expired challenge is 401
   `auth-expired`.
4. Rotation. A bound producer can only be rebound with a
   signed challenge from the currently bound wallet, plus a
   bind signature from the new wallet, in one `POST /bind-auth`
   call. Without the old wallet, a second bind is rejected.

`POST /register-batch` for a producer that does not exist yet
can bind and create in the same call: include `authAddress`
and `authSignature` for the bind message, and the maker is
created bound to that wallet. Without them it is 403
`auth-required`, and no maker is created, so knowing an email
alone can never squat a producer or register batches as them.

What the signed challenge does not prove: it proves control
of the bound wallet, not control of the email inbox. A first
registration is still first come for an email, and the gates
that stop a squatter from going Live are the automatic domain
check, which approves a domain only when its maker is Verified
or Certified on chain, the domain matches the maker profile
domain on chain, and the automatic checks do not fail, and
the human verification review before any Live batch. The one time email code path is
the alternative that proves inbox control instead: the relayer
would email a single use code to the producer address, and the
producer sends it back with the write. It is documented here
as the alternative, but it is not implemented in v0.8, because
it needs an email sending service, and the signed challenge
covers the wallet path with no service at all. A producer with
no wallet at all must use the email code path once it exists,
or have the operator bind a wallet for them after checking
their email out of band. Do not weaken the signed challenge
to accept an email alone: that was the v0.6 hole.

`POST /record-scan` and `POST /use-concealed` stay
permissionless, by design. They are shopper actions, and
`recordScan` is permissionless on chain. `GET /` and
`GET /health` are public.

## CORS, v0.8

The relayer only answers browser requests from the TrueOrigin
site origin, `https://alo-elihs.github.io`, and
`http://localhost:8787` for local testing. Any other Origin
gets 403 `origin-not-allowed` and no CORS headers, on every
method including preflight `OPTIONS`. A request with no Origin
header, curl and server to server calls, is not a browser
request and is answered without CORS headers.

Configure the allowlist with `RELAYER_ALLOWED_ORIGINS`, comma
separated, in `relayer/.env` for the Node server or as a var in
`wrangler.toml` for the Worker. Leave it empty for the default
two origins. The check lives in `relayer/handler.mjs`, shared
by the Node server and the Worker, so both enforce the same
list. There is no `Access-Control-Allow-Origin: *` anywhere in
v0.8.

## How it works

The contract requires the signer to equal the maker:
`registerBatch` checks the signature recovers to `msg.sender`,
and `onlyMaker` requires `msg.sender` to be a maker. A relayer
cannot sign as a producer with the relayer wallet, because then
the relayer would be the on chain maker, and its Verified status
would be laundered onto every producer that used it. That would
break the v0.4 trust model.

So the relayer creates one custodial test wallet per producer,
held server side only, never in the browser and never in
GitHub. That wallet registers as the maker on chain, signs its
own birth records, and sends its own batch transactions. The
relayer funds it with test POL from the relayer wallet before
each step, topping up only when the producer wallet is below
the amount needed. Gas is still paid from the relayer test
wallet, just through the producer wallet.

A relayed producer starts Unverified, level 0, exactly like a
wallet producer. The full relayed flow is:

1. `POST /register-maker` with name, company email, domain,
   company prefix, GS1 prefix, and business registration, plus
   `authAddress` and `authSignature` to bind the producer
   wallet. The relayer creates the producer wallet, funds it,
   and registers it as a maker. Level 0, Unverified.
2. `POST /auth-challenge` with the email, sign the message
   with the bound wallet, then `POST /submit-verification`
   with the evidence pack hash, legal name, business
   registration, GS1 prefix, domain, and email, plus
   `{ auth: { nonce, signature } }`. The producer page builds
   the pack in the browser, hashing the certificate files, and
   only the hash goes on chain. The maker moves to Pending,
   level 1.
3. A human reviewer checks the evidence. The owner calls
   `verifyMaker` on the producer wallet address. Level 2,
   Verified. A lab attestation can then make it Certified,
   level 3, with `certifyMaker`.
4. `POST /auth-challenge`, sign, then `POST /claim-prefix`
   with the company prefix and GS1 prefix, plus the auth
   object. The relayer proves domain and GS1 control with
   hashes, and the prefix is owned by this maker on chain.
5. `POST /auth-challenge`, sign, then `POST /register-batch`
   in Live mode, with the product, GTIN, batch, expiry, pack
   type, and count, plus the auth object. The relayer checks
   the maker level and the prefix owner, generates wallet
   style serials and concealed codes, signs each birth record
   with the producer wallet, and registers the batch in one
   transaction. It returns serials, concealed codes,
   transaction hash, explorer link, and the record JSON, so
   the producer page can print the same labels as the wallet
   path.

`recordScan` is permissionless, so the relayer wallet itself
sends scan and concealed use transactions. A concealed use is
checked against the stored code hash first, then proved on chain
with `recordScanWithConcealed`, which checks the code against
the hash stored on chain, so a second use is rejected before any
gas is spent, and a unit with no stored hash cannot be checked
at all. Since v0.9.2 there is no legacy path that burns the flag
with no proof. See `docs/SELF-AUDIT.md`, check 6.

## Endpoints

Base URL is the deployed relayer. All POST bodies are JSON.
All responses are JSON with `ok: true` or `ok: false` plus an
`error` code and a plain `detail` message. Rate limits return
429 with `error: rate-limited`. Writes without a valid signed
challenge return 401 or 403 with `error: auth-missing`,
`auth-invalid-signature`, `auth-invalid-nonce`,
`auth-expired`, or `auth-required`.

| Endpoint | What it does |
| --- | --- |
| `GET /` or `GET /health` | Service, version, chain id, contract, relayer wallet, `approvedDomains: "automatic"`, `authRequired: true`, and spend today: `spendDay`, `spendTodayPol`, `dailySpendCapPol`, `dailySpendRemainingPol`. No key needed. |
| `POST /register-maker` | `{ name, email, domain, companyPrefix, gs1Prefix, businessReg, authAddress, authSignature }`. Creates the custodial producer wallet and registers it as a maker. Returns `makerAddress`, `authAddress`, `txHash`, `explorerUrl`, `level: 0`. Rejects a bad email and a domain mismatch. Any company domain can register, v0.8.1, it starts Unverified, level 0, with no Live batch and no Green until it is verified. Rejects a bind signature that is not from `authAddress` with 400 `auth-invalid-signature`. Idempotent: a second call for the same email returns the existing maker, and can bind a wallet to a producer that was created unbound. |
| `POST /auth-challenge` | `{ email }`. Returns `{ nonce, message, expiresAt, authAddress, ttlSeconds: 600 }`. Sign `message` with the bound wallet and send `{ auth: { nonce, signature } }` with the write. Unknown email is 404, unbound producer is 409. |
| `POST /bind-auth` | `{ email, authAddress, authSignature }`, plus `{ auth }` for rotation. Binds a producer wallet to an unbound producer, or rotates it with a challenge signed by the old wallet. Returns `authAddress`, `alreadyBound`. |
| `POST /submit-verification` | `{ email, evidenceHash, legalName, businessReg, gs1Prefix, domain, auth }`. Submits the evidence hash on chain from the producer wallet. Maker moves to Pending, level 1. Returns `txHash`, `level: 1`. |
| `POST /claim-prefix` | `{ email, companyPrefix, gs1Prefix, auth }`. Claims the company prefix on chain from the producer wallet. Returns `txHash`, `owner`. Rejects a prefix owned by another maker with 409 `prefix-already-claimed`. |
| `POST /dispute-prefix` | `{ email, companyPrefix, proofHash, auth }`. Files a dispute claim on chain from the producer wallet, with a hash of trademark and GS1 proof. Returns `txHash`. Resolution is owner only. |
| `POST /register-batch` | `{ email, makerName, makerLocation, product, gtin, batch, produced, expiry, labResult, companyPrefix, productPrefix, packType, count, mode, domain, domainToken, labId, labSignature, auth }`, or `authAddress` plus `authSignature` instead of `auth` when the producer does not exist yet. `mode` is `live` by default, or `test`. Live needs level 2 or 3, a prefix owned by this maker, and a domain that matches the maker profile domain on chain, approved automatically, v0.8.1. There is no manual allowlist step and no redeploy per domain. Test allows level 0 or 1 and is marked `testOnly: true`. Live batches run the automatic verification checks, `runAllChecks` or the free TrueOrigin ID fallback when the producer has no GS1 prefix, before the batch is registered. A failed check rejects the batch with 403 `verification-check-failed` and opens a review queue entry. A manual check does not block an already Verified maker, but it is recorded in the review queue and returned in the response as `verification`. A lab attestation supplied with `labId` and `labSignature` is verified against the lab registry first, and a bad attestation rejects the batch with 403 `lab-attestation-invalid`. Test mode skips the automatic checks and says so in `verification: { ran: false }`. Returns `serials`, `concealedCodes`, `concealedCodeHashes`, `concealed`, `packType`, `placement`, `verdict` (`Green` only for a Live batch from a Verified or Certified maker with its own prefix, otherwise `Amber`), `txHash`, `blockNumber`, `explorerUrl`, `contract`, `makerAddress`, `makerLevel`, `verification`, and `record`. Expiry accepts unix seconds or a date string like "20 Nov 2028". Count is 1 to 20. |
| `POST /record-scan` | `{ gtin, serial, place }`. Records one scan on chain from the relayer wallet. No auth, it is a shopper action. Rejects a bad checksum serial and an unknown serial. Returns `scanCount`, `txHash`. |
| `POST /use-concealed` | `{ gtin, serial, code, place, packType }`. Checks the code against the stored hash, in the relayer store when the relayer registered the batch, or on chain when the batch was registered through a wallet, checks the on chain used flag, then records the first use on chain with `recordScanWithConcealed`. No auth, it is a shopper action. A wrong code is 400 `concealed-mismatch`, a second use is 409 `already-used`, both before any gas is spent. A unit with no stored hash anywhere is 409 `no-concealed-hash`: the code cannot be checked, and it is not treated as a first use. Returns `status: first-use`, `hashVerified`, `scanCount`, `txHash`. |
| `POST /review-queue` | v0.8-verify, operator only: `{ operatorKey }`. Lists the review queue, open first, with the maker address, email, evidence hash, automatic checks, and recommendation. Without `RELAYER_OPERATOR_KEY` set, 503 `operator-key-not-configured`. Wrong key, 401 `operator-auth-failed`. |
| `POST /review-decision` | v0.8-verify, operator only: `{ operatorKey, id, decision, note }`. Decision is `approve`, `reject`, or `reinstate`, and a note is required. Records the decision, the date, and the note, and returns the entry plus the on chain next step for the owner: `verifyMaker` after approve, `unverifyMaker` or `deactivateMaker` after reject, `reactivateMaker` then `verifyMaker` after reinstate. The relayer never verifies a maker itself. |
| `POST /verify-lab-attestation` | v0.8-verify: `{ labId, makerAddress, signature }`. Verifies a lab attestation signature against the lab registry. Returns `{ valid, labId, labName, reason }`. No key needed, it only reads. |
| `POST /register-lab` | v0.8-verify, operator only: `{ operatorKey, id, name, country, accreditationBody, accreditationNumber, publicKey }`. Adds a lab to the registry. Add a lab only after a human checked its ISO/IEC 17025 accreditation with the issuing body. The registry starts empty on purpose, no lab is trusted by default. |
| `POST /publish-record` | v0.9, free, no key, no account: `{ record, hash }`. Stores a public birth record in the free relayer store, 100 KB per record, 1,000 records in the store. Concealed codes are refused. This is NOT IPFS, and the response says so plainly. Returns `{ hash, url, storage: "relayer" }`. |
| `GET /record/<hash>` | v0.9, free, no key, no account: serves a birth record stored by `/publish-record`, by its 0x plus 64 hex hash. 404 when no record with that hash is in the store. |

Rate limits live in the store, not in memory, so they
survive a restart and a Worker cold start: 60 requests a
minute per IP, 3 batch registrations an hour per email, 5
concealed attempts per 10 minutes per serial. The email batch
limit is checked after auth and after the verification gate,
so an unauthenticated caller cannot burn a real producer
quota, and a rejected batch costs no quota.

Daily spend cap, v0.8: 1.0 POL per day by default, testnet,
configurable with `RELAYER_DAILY_SPEND_CAP_POL`. It counts
producer funding top ups, at the full funded amount, which is
a conservative over count when a wallet only needed a top up,
so the cap trips early, never late. A batch that would break
the cap is rejected with 429 `daily-spend-cap` before any gas
is spent. Past 80 percent of the cap, batch and maker
responses carry a `spendWarning`, and the health endpoint
reports spend today. The cap resets at midnight UTC. Scan gas
paid directly by the relayer wallet is not counted in v0.8,
so the operator still watches the wallet balance.

## Files

- `relayer/handler.mjs` is the whole API, with no server in
  it. It exports `createRelayer`, used by the Node server, the
  Worker, and the tests. It also exports the auth message
  builders, the CORS helpers, the verdict rule
  `productVerdict`, and the persistent rate limiter.
- `relayer/chain.mjs` is the live ethers adapter for Amoy. It
  refuses any chain id other than 80002, and tops up a producer
  wallet only when it is below the amount needed.
- `relayer/server.mjs` is the local Node server, plain Node
  http, no framework. Run it with `npm run relayer`. It stores
  producer wallets and concealed code hashes in
  `relayer/data.json`, which holds private keys, is gitignored,
  and must never be shared or committed. In v0.8 the store is
  encrypted at rest when `RELAYER_STORE_KEY` is set.
- `relayer/worker.mjs` is the Cloudflare Workers entry point,
  same handler, same API. It loads and saves the store in
  Workers KV when a `RELAYER_KV` binding exists, encrypted at
  rest when `RELAYER_STORE_KEY` is set, and keeps it in memory
  only when it does not. Memory alone does not survive a cold
  start, so a live Worker deployment needs the KV binding.
  Rate limits, daily spend, and auth nonces live in the same
  store, so they survive a cold start too.
- `relayer/store-crypto.mjs` is the store encryption, AES-256-GCM
  over WebCrypto, so the same code runs in Node and in Workers.
  It exports the encrypt and decrypt helpers, the key generator,
  and the offline backup export and import. A backup file is
  an encrypted blob plus a manifest with counts only, no keys
  and no producer secrets.
- `relayer/backup.mjs` is the backup CLI, Node only, no network.
  `node relayer/backup.mjs keygen` prints a fresh store key.
  `node relayer/backup.mjs export [out-file]` writes an
  encrypted backup. `node relayer/backup.mjs verify <file>`
  decrypts a backup and prints counts only. `node
  relayer/backup.mjs restore <file> [--force]` writes a backup
  back to the store file. It never prints a key, a private key,
  or a concealed code. Shortcuts: `npm run relayer:backup` and
  `npm run relayer:keygen`.
- `relayer/.env.example` is the settings template, placeholders
  only. Copy it to `relayer/.env` and fill it in. Never commit
  a real `.env` file.
- `test/relayer.mjs` tests the handler with a mock chain that
  spends no gas. 29 tests, including the signed challenge auth,
  the bind and rotation flow, the email alone attack, the
  Unverified can never be Green rule, CORS rejection over real
  HTTP, the encrypted store and backup roundtrip, the persistent
  rate limit across a store reload, and the daily spend cap.

## Encrypted store and backup, v0.8

The store holds producer private keys, so in v0.8 it is
encrypted at rest with AES-256-GCM whenever a store key is
configured. The key is `RELAYER_STORE_KEY`, 64 hex characters,
32 bytes, from the environment only. Generate one with:

```sh
node relayer/backup.mjs keygen
```

Put it in `relayer/.env` for the Node server, or set it with
`npx wrangler secret put RELAYER_STORE_KEY` for the Worker.
Never commit a real key, never log one, never return one in an
API response, never paste one in a chat. A store file or KV
value encrypted with it is useless without it, and a backup
file is the same encrypted blob, so keep the key and a backup
in a safe place outside the repo, for example a password
manager. Losing the key loses the producer wallets, exactly
like losing the plaintext file did in v0.6, only now a stolen
file is useless without the key.

Without the key the store is written as plaintext and the
server warns at startup: local testing only. A v0.6 plaintext
store loads as before, and is encrypted on the next save once
a key is set. A store that is already encrypted cannot load
without the key, and the server refuses to start with a clear
error instead of silently starting empty.

Back up with:

```sh
npm run relayer:backup
```

That writes `relayer/backup-YYYY-MM-DD.json`, an encrypted
backup with a manifest of counts only. Keep it in a safe place
outside the repo, never commit it. Verify one with `node
relayer/backup.mjs verify <file>`, which prints counts only,
never keys or codes. Restore with `node relayer/backup.mjs
restore <file>`, which refuses to overwrite a store that
already holds producers unless `--force` is passed.

## Deploy free, Cloudflare Workers

No card is needed for a free Cloudflare account. The free plan
includes a daily request allowance, about 100,000 requests a
day at the time of writing, verify it on the Cloudflare pricing
page when you deploy. That is far more than a test relayer
needs.

The relayer is NOT deployed yet. Do not deploy it until the
funding step below is done, and do not set `RELAYER_URL` in the
pages until the Worker URL is live and checked. `RELAYER_URL`
is empty in `producer.html` and `scan.html` for now, and both
pages say the relayer is not live yet.

1. Make a free Cloudflare account at https://dash.cloudflare.com,
   no card. Do not create any other account for this.
2. Install Wrangler on your own machine, `npm install -g wrangler`,
   then `npx wrangler login` and follow the browser sign in.
3. From the repo root, create `wrangler.toml` with the Worker
   name, the main file, and the vars. Example, fill in your own
   values:
   ```toml
   name = "trueorigin-relayer"
   main = "relayer/worker.mjs"
   compatibility_date = "2026-12-08"
   [vars]
   AMOY_RPC_URL = "https://polygon-amoy-bor-rpc.publicnode.com"
   CONTRACT_ADDRESS = "0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7"
   # Optional extra list only, v0.8.1. Empty refuses nothing.
   # A domain is approved automatically when its maker is
   # Verified or Certified, the domain matches the maker
   # profile, and the automatic checks do not fail.
   RELAYER_APPROVED_DOMAINS = ""
   RELAYER_ALLOWED_ORIGINS = "https://alo-elihs.github.io,http://localhost:8787"
   RELAYER_DAILY_SPEND_CAP_POL = "1.0"
   [[kv_namespaces]]
   binding = "RELAYER_KV"
   id = "<your KV namespace id>"
   ```
4. Make the KV namespace first, `npx wrangler kv namespace create RELAYER_KV`,
   and put the id it prints into `wrangler.toml`. Without KV the
   Worker forgets producer wallets, concealed hashes, rate
   limits, spend, and auth nonces between requests, so this
   step matters.
5. Make a fresh test wallet for the relayer, only for Amoy,
   never a wallet that holds real funds. Fund it free from the
   Polygon faucet, https://faucet.polygon.technology, Amoy, POL.
   The relayer wallet is Wallet B,
   0xF9e02721bB31c51830055d24acfc8E9Ef658A8d3, funded free
   from the Polygon faucet on 2026-12-08 with 1.0 POL, and
   0.7356 POL remained after the test batch on 2026-12-08.
   A batch costs about 0.11 POL for 3 units, and the relayer
   funds 0.2 POL per batch, plus 0.05 POL to create a maker.
   Top the wallet up free from the faucet when it runs low,
   at least 1.0 POL to cover the daily spend cap. Do not
   spend money on this: the faucet is free, and if it
   refuses, wait a day and try again, do not buy POL.
6. Set the secrets, never in code, never in `wrangler.toml`:
   `npx wrangler secret put RELAYER_PRIVATE_KEY`, then paste the
   relayer test wallet private key when asked. It is stored by
   Cloudflare, not in the repo. Then generate a store key,
   `node relayer/backup.mjs keygen`, and set it the same way:
   `npx wrangler secret put RELAYER_STORE_KEY`. Then, v0.8-verify:
   create a free Companies House REST API key at
   developer.company-information.service.gov.uk, no card, and set
   it with `npx wrangler secret put COMPANIES_HOUSE_KEY`. It is
   server side only, never in the browser or in GitHub, and
   without it the UK registry check is manual, never a pass.
   Invent a strong random operator key and set it with
   `npx wrangler secret put RELAYER_OPERATOR_KEY`. It guards the
   review queue and the lab registry, and is sent in the JSON body
   as `operatorKey`.
7. Deploy: `npx wrangler deploy`. The Worker URL is printed,
   like `https://trueorigin-relayer.<your name>.workers.dev`.
8. Check it: open that URL in a browser. It returns the health
   JSON, service `trueorigin-relayer`, version `0.8.0`, chain id
   80002, and the contract address. Check the health spend
   fields too: `spendTodayPol` should be `0.0` and
   `dailySpendCapPol` should be `1.0` on a fresh deploy.
9. Point the site at it. Set `RELAYER_URL` at the top of the
   inline script in `producer.html` and in `scan.html` to the
   Worker URL, with no trailing slash, then publish the two
   pages to GitHub Pages. Until then `RELAYER_URL` is empty and
   both pages say the relayer is not live yet, and fall back to
   the wallet path and the local device record.
10. No manual allowlist step, v0.8.1. A producer domain is
    approved automatically when its maker is Verified or
    Certified on chain, the domain matches the maker profile
    domain on chain, and the automatic checks do not fail.
    Do not add a domain to `RELAYER_APPROVED_DOMAINS` and do
    not redeploy per producer. That setting is an optional
    extra list only, and an empty list refuses nothing.

## Run free, local Node server

For testing on your own machine, no account at all:

```sh
cp relayer/.env.example relayer/.env
# fill in AMOY_RPC_URL and RELAYER_PRIVATE_KEY in relayer/.env, test wallet only
# RELAYER_APPROVED_DOMAINS is optional only, v0.8.1, empty refuses nothing
# generate a store key: node relayer/backup.mjs keygen
npm run relayer
```

The server listens on http://localhost:8787 by default, checks
the chain id is 80002 before it serves anything, and prints the
relayer wallet address, the approved domains, the allowed
origins, and the daily spend cap. Set `RELAYER_URL` in
`producer.html` and `scan.html` to `http://localhost:8787` to
try the wallet free path locally. The local server is for
testing only: it is not reachable from a shopper phone, and its
store file holds the producer keys, encrypted when
`RELAYER_STORE_KEY` is set.

## Security limits

1. The relayer is custodial. It holds producer test wallet
   keys and its own key server side. Anyone who gets those keys
   can spend the relayer test POL and register products as those
   producers. Never log a key, never put one in GitHub, never
   return one in an API response, never paste one in a chat.
   The store file `relayer/data.json` and the KV namespace
   hold private keys: treat them as secret, and back them up
   only as an encrypted backup file in a safe place, with the
   store key kept separately. Rotate the relayer wallet if they
   ever leak.
2. The relayer never verifies a maker. It only submits the
   evidence hash and checks the level the owner set. A human
   reviewer and the owner are the verification. The automatic
   domain check is a second gate, not a substitute: a domain
   is approved only when its maker is Verified or Certified,
   the domain matches the maker profile, and the automatic
   checks do not fail.
3. The relayer pays gas, so it can be drained by spam. Rate
   limits live in the store now, per IP, per email, and per
   serial, and batch funding is capped at 0.2 test POL per
   batch, with a daily spend cap of 1.0 POL by default. Watch
   the relayer wallet balance on Amoy Explorer, and top it up
   from the faucet. The cap counts producer funding top ups
   only, not scan gas, so it is not a complete spend limit.
4. Concealed code hashes are stored on chain at batch
   registration, with `registerBatchWithConcealed`, and by the
   relayer in its store, so it can verify a code by hash before
   any gas is spent. A batch registered through a wallet instead
   has no hash in the relayer store, but it has one on chain
   since v0.9.2, so the concealed check is proved against the on
   chain hash. A unit with no stored hash anywhere cannot be
   checked at all: the relayer answers 409 `no-concealed-hash`
   and the flag is not burned. The maker can store the hash with
   `setConcealedCodeHash` before first use.
5. The store is encrypted at rest with AES-256-GCM when
   `RELAYER_STORE_KEY` is set, and the offline backup export
   is the same encrypted blob. Without the key the store is
   plaintext, local testing only. There is still no
   replication: one store file locally, or one KV key on
   Workers. If both the store and the backup are lost, producer
   wallets and concealed hashes are lost with them, and batches
   registered through the relayer cannot be checked by hash
   any more, although the on chain records and used flags
   still stand. Keep a backup and keep the key separately.
6. Auth is a signed challenge from the producer wallet bound
   to the email. It proves wallet control, not inbox control.
   A first registration is first come, and the email code
   alternative that proves inbox control is documented but not
   implemented in v0.8. Do not accept an email alone for a
   write: that was the v0.6 hole, and the tests pin it shut.
7. CORS is restricted to the TrueOrigin site origin and
   localhost for testing. That stops another website from
   calling the relayer from a visitor browser, but it is not
   auth: a server side caller sends no Origin header, and the
   signed challenge is what stops them from writing.
8. Amoy testnet only. The chain adapter refuses any other
   chain id. The contract is not audited. Do not deploy the
   relayer or the contract to mainnet on this basis, and do
   not trust either with real money or real product claims
   until they have a review.
9. The relayer wallet balance is the hard limit. After the
   v0.4 deploy the deployer wallet held 0.0407 test POL. A
   batch costs about 0.11 POL for 3 units at the gas price
   seen in the live test, and the relayer funds 0.2 POL per
   batch, plus 0.05 POL to create a maker. Get a fresh faucet
   claim before any live relayer batch: at least 1.0 POL for
   the relayer wallet. The last claim was about 06:45 EST on
   2026-12-08, so expect the faucet to rate limit a second
   claim for a day, until about 2026-12-09.

## What is still not live

The relayer code is built and tested, 42 tests in
`test/relayer.mjs`, and the Worker is deployed live at
https://trueorigin-relayer.trueorigin.workers.dev, v0.8.0,
on Polygon Amoy, contract
0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7. `RELAYER_URL`
is set in `producer.html` and `scan.html`, so the wallet
free path is live. Domain approval is automatic, v0.8.1:
a domain is approved when its maker is Verified or
Certified, the domain matches the maker profile, and the
automatic checks do not fail, with no manual allowlist
step. Nothing in this repo creates a Cloudflare account,
spends money, or deploys to mainnet on its own.
