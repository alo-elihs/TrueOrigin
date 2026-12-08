# TrueOrigin on chain, v0.8 verified makers, Polygon Amoy

v0.8 is deployed live on Amoy. The live
contract is v0.8, at `0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7`, with reads on the views contract at `0x18e018F13884f6eaaE01ac2b44ac3e2affffEfF1` and the version directory at `0x18AAC3dD7f1b4703042AEE002660dFE989ccfA34`.
See "Live deployment, v0.4" below, and "v0.4 verified maker system"
for what v0.4 changes.

TrueOrigin v0.4 is LIVE, not demo. Any producer can register as a maker, register a real batch on chain, print QR labels, and any shopper can scan them live. The ledger is a smart contract on the Polygon Amoy testnet, so any shopper anywhere can read the same record, the same scan count, and the same signatures. This is still Amoy testnet, not mainnet, until Abass chooses mainnet.

## v0.5 pack types, two step scan, zero cost

v0.5 changes the producer and scan pages only, no new contract.
The live contract is v0.8. Pack types: Box, concealed code
inside the pack under a seal; Bottle cap, concealed code under
the cap, for water, soft drinks and other single exposed
products; Label scratch, concealed code on the label under a
scratch layer. The producer tool asks for the pack type, prints
the second code in the right place, and the JSON download holds
the pack type, the placement, and the concealed code hashes.

Consumer check is two steps. Step 1, before you buy: point a
phone camera at the public QR, one tap opens the camera when
the browser supports a QR detector, manual entry is the
fallback, no app, no account, no wallet, no sign in, verdict
in seconds. Step 2, after you open: enter the concealed code
from the place the pack type says. It is verified locally by
SHA 256 hash, shows First use or Already used, and is recorded
as used in local storage on that device only. On chain
recording needs the relayer, built in v0.6 and not deployed yet.

Zero cost stack: GitHub Pages free, no custom domain needed,
Polygon Amoy testnet free, test POL free from the faucet, no
paid service, no backend server, no real money. Producer
registration still needs a wallet and free test POL on Amoy.
A free relayer for a fully wallet free producer flow is built
in v0.6, in `relayer/`, and is not deployed yet. See
`docs/RELAYER.md`.

## v0.6 relayer, wallet free producer flow, verification not lowered

v0.6 adds the relayer and changes no contract. The live
contract stays v0.4. The relayer pays Amoy test gas so a
producer can register with no wallet and no gas, and a
concealed use is recorded on chain, so any other shopper sees
Already used. Endpoints: `POST /register-maker`,
`/submit-verification`, `/claim-prefix`, `/dispute-prefix`,
`/register-batch`, `/record-scan`, `/use-concealed`.

Verification is not lowered. The wallet free path is
convenience only. The relayer checks `makerVerificationLevel`
before a Live batch: level 2 or 3, Verified or Certified, is
required, and the company prefix must be owned by that maker
on chain, checked with `getPrefixOwner`. A batch from an
Unverified or Pending maker is rejected for Live use. Test
mode exists to try the flow, but a test batch is marked test
only and its products show Amber, never Green. A duplicate
prefix claim is rejected, and a dispute filed through the
relayer is resolved by the owner only, with an upheld dispute
deactivating the squatter maker and their products. A scammer
who registers first with a real company name gets an
Unverified maker account and nothing more, no Live batch, no
Green, no prefix, until a human reviewer checks business
registration, GS1 certificate, and domain. The relayer never
verifies a maker itself.

The relayer creates one custodial test wallet per producer,
held server side only. That wallet registers as the maker,
signs its own birth records, and sends its own batch
transactions, funded with test POL from the relayer wallet.
The relayer cannot sign as a producer with its own wallet,
because the contract requires signer equals maker, and using
the relayer wallet as the maker would launder its Verified
status onto every producer. `RELAYER_URL` is empty in
`producer.html` and `scan.html` until the relayer is deployed
free, so the wallet free path says it is not live yet. Full
guide, endpoints, and security limits are in
`docs/RELAYER.md`. The relayer wallet needs a fresh faucet
claim before it can pay for a batch: the deployer wallet held
0.0407 test POL after the v0.4 deploy.

## v0.7 automatic verification checks, wired in v0.8-verify

v0.7 was built on branch `v0.7-auto-check` and is now merged and wired
in v0.8-verify. It changes no contract. It adds `verification/checks.mjs`,
`verification/demo.mjs`, and `test/verification.mjs`, and the full guide
is in `verification/README.md`. `runAllChecks` is wired into the
producer Verify my company flow in `producer.html` and into the relayer
in `relayer/handler.mjs`, so a Live batch is rejected when an automatic
check fails, anything manual goes to a human, and the relayer never
verifies a maker itself.

There is no single global database, so v0.7 checks three separate
places, plus trademark for disputes: GS1, the country business
registry, and domain control. This is worldwide, every country, not
just Nigeria and the UK. Nigeria CAC and UK Companies House are
examples of country registries, not a limit. Where a country has no
free registry API, the check falls back to manual human review, never
to a pass, and never to a rejection just because the country is not
Nigeria or the UK.

- GS1: Verified by GS1, the successor to GEPIR, free web lookup,
  30 searches a day, no public JSON API without a GS1 member login.
  Automatic now: the GTIN check digit, and whether the supplied GS1
  company prefix is the start of the GTIN. The licence lookup stays
  manual, run in the free web search.
- Business registry: automatic now for more than the UK, v0.9.1.
  UK Companies House has a free API, but it needs a free REST API
  key, no card, 600 requests per 5 minutes. The key lives in the
  relayer server side secret store only, never in the browser or in
  GitHub. Brazil is automatic through BrasilAPI by CNPJ, free, no
  key, monthly data. US public companies are automatic through SEC
  EDGAR by CIK or stock ticker, free, no key. EU makers are
  automatic through VIES when a VAT number is supplied, free, no
  key, and it proves VAT registration, not incorporation. Any
  company with an LEI is automatic through GLEIF, free, no key,
  worldwide. Nigeria CAC has no public API, a web form with a
  CAPTCHA, so a human runs the CAC public search as the final
  check, with a partial automatic check through OpenCorporates
  when a free token is set, 200 requests a month, server side
  secret only, never in the browser or in GitHub. US private
  companies are automatic through OpenCorporates when the token
  is set, otherwise a human checks the state register. Every
  other country without a token or an LEI is manual, with the
  same rule, never a pass and never a rejection just for the
  country. `registryCheckForCountry` in `verification/checks.mjs`
  returns the automatic or manual status, the source, and the
  limit for each country, so the site tells the truth about each
  one. The producer page has optional VAT number, LEI, US state,
  and stock ticker fields, and the relayer passes them into the
  Live batch gate.
- Domain control: a DNS TXT record, `trueorigin-verify=<token>` at
  `_trueorigin-verify.<domain>`, read back from public DNS, free
  with no key. The email must come from the claimed domain, and a
  domain that shares no word with the company name is flagged as a
  possible lookalike for a human.
- Trademark: WIPO Global Brand Database, free public web search,
  no public API, so a human runs it. An exact mark owned by someone
  else is a fail and supports a dispute.

Every check returns pass, fail, or manual, with a reason and a
source, never a bare boolean. A check that cannot run is manual,
never a pass, and a failed check falls back to Unverified with
human review, never to a pass. Recommendation: Certified needs
every check to pass plus a lab attestation, Verified needs GS1,
registry, and domain to pass, Pending means no fail but something
is manual, Unverified means a check failed.

## v0.8-verify: review queue, reinstatement, lab registry, free TrueOrigin ID

v0.8-verify is the wiring that makes v0.7 real. It is on branch
`v0.8-verify`, and it is published to GitHub main with the v0.8
pages. The live contract is still v0.4, so the on chain parts that
need the v0.8 contract, `reactivateMaker` and the owner approved
prefix claim queue, are in the published code and in the v0.8
contract, but they do not run on the live contract until the v0.8
contract deploys to Amoy. That deploy is blocked on test POL, see
the v0.8 status section below. Everything else in this section runs
today, on the live site, with the v0.4 contract.

- Producer page. `producer.html` runs `runAllChecks` in the
  browser before the maker submits, with a Run automatic checks
  first button. The maker sees which checks passed automatically
  and which need a human, with the source for each, and the
  evidence pack hash submitted on chain covers the same fields:
  legal name, country, business registration, GS1 prefix or free
  TrueOrigin ID, fallback GTIN, domain, company email, domain
  token, the automatic check summary, and the lab attestation
  fields. The country field is a 2 letter code, and the checks
  work worldwide, every country, not just Nigeria and the UK.
- Relayer. `relayer/handler.mjs` calls `runAllChecks` before a
  Live batch, after the level and prefix gates. A failed check
  rejects the batch with a 403, and the failure is recorded in the
  review queue. A manual check does not block a maker a human
  already verified, but it is recorded in the review queue for a
  human to look at, and it is returned in the batch response.
  Test batches skip the gate and say so. The relayer never
  verifies a maker itself: only the owner calls `verifyMaker` or
  `certifyMaker`, after human review. The Companies House key
  lives in the relayer server side secret store only, as
  `COMPANIES_HOUSE_KEY`, never in the browser or in GitHub.
- Review queue. `docs/REVIEW.md` is the full guide, and
  `review.html` is the operator page. The queue lists Pending
  makers with their evidence hash, checks, and recommendation,
  with approve, reject, and reinstate actions for the owner, and
  a plain statement of who reviews, how long it takes, 3 working
  days for a complete pack, 14 for a dispute, 7 for an appeal,
  and how to appeal. The queue is operator only, guarded by
  `RELAYER_OPERATOR_KEY`. Decisions are recorded first, then the
  owner makes the on chain call.
- Reinstatement. A deactivated maker can come back. The v0.8
  contract adds `reactivateMaker`, owner only, which restores a
  deactivated maker to Pending, level 1, with no verification, so
  its products stay Amber until `verifyMaker` runs again. A
  prefix taken away by an upheld dispute is not restored, the
  maker must claim a prefix again with fresh proof. On the live
  v0.4 contract there is no `reactivateMaker`, so a deactivated
  maker cannot be reinstated on chain until the v0.8 contract
  deploys. The review queue records the decision either way, so
  the appeal is not lost.
- Lab registry. `verification/labs.mjs` holds the lab registry,
  which starts empty on purpose. No lab is trusted by default.
  A lab is added only after a human checks its ISO/IEC 17025
  accreditation with the issuing body. A lab attestation is a
  signature over the exact message "TrueOrigin lab attestation"
  with the maker address and the lab id, verified with
  `verifyLabAttestation` before Certified is recommended. The
  free text `labResult` earns nothing. The relayer has a
  `POST /verify-lab-attestation` endpoint, and an operator only
  `POST /register-lab` endpoint. The producer page has lab id
  and lab signature fields for Certified.
- Free TrueOrigin ID. The fallback promised in the proposal is
  built and tested, in `verification/checks.mjs`:
  `generateFallbackGtin`, `checkFallback`, and
  `runFallbackChecks`. A small producer without a GS1 licence
  gets a deterministic 14 digit GTIN starting 02, in the GS1
  restricted circulation range, which GS1 reserves for internal
  use and never allocates as a company prefix, derived from the
  company name, business number, and country, with a real GS1
  check digit. The scan says "Verified via TrueOrigin free ID,
  not GS1", so nobody is misled. The fallback path uses the same
  recommendation rules as the GS1 path. Verified through the
  fallback is real verification, of the business and the domain,
  not a pretend GS1 licence.
- Languages. The producer registration form and the customer
  check result are shown in the country official language, with
  auto detect from the browser, a manual language selector, and
  English as the fallback when a translation is missing. The
  languages live in the repo as language files in `i18n/`, one
  file per language, starting with English, French, Spanish,
  Arabic, Portuguese, Chinese, Hindi, Russian, German, and
  Swahili, 54 keys each. A new country language is one new file
  plus one line in `core/i18n.js`. The country is chosen by the
  user, never assumed from an IP address. See `docs/I18N.md`.

## v0.8 status, and the single source of truth

v0.8 fixes the audit limits: the anti copy core, verification trust,
relayer safety, false Green risks, continuity, producer scale,
consumer scan, cost, and docs. It is published to GitHub main, but
the v0.8 contract is not deployed to Amoy yet, it needs a 0.5 POL
faucet claim, so the live contract is still v0.4. The live site
serves v0.8 content. See `README.md`.

Source of truth: `VERSION.json` holds the version, the contract
address, the chain id, and the relayer URL. `config.js` is
generated from it plus the compiled ABI in
`build/ProductRegistry.json` by `node scripts/generate-config.mjs`.
Do not edit the address in any one page on its own. The pages
`producer.html`, `scan.html`, `verify.js`, `makers.html`, and
`relayer/chain.mjs` still carry their own inline copies of the
address and a minimal ABI, because those files belong to other
workstreams and were not rewired in v0.8. `config.js` plus
`VERSION.json` are the files to edit, and the inline copies are
the files to keep in sync, until the pages are rewired to load
`config.js` and read `window.TrueOriginConfig`. The full list is
in the header of `scripts/generate-config.mjs`.

## Scan place: coarse region only, never free text on chain

`recordScan` and `addEvent` in the v0.4 contract take a free text
string for the place. That is a hole, not a feature: free text on
chain is public forever, and a shopper's exact place, a shop name,
or a note about a person must never go there. The rule, until a
contract change can enforce it, is that callers pass only the
output of `coarsenScanPlace()` in `core/epcis.js`. "Paris, France"
becomes "France", "Ilorin, Nigeria" becomes "Nigeria", and
anything with no comma becomes "Unknown region". A scan place on
chain is a coarse region, never a street, a shop, a free text
note, or anything that identifies a person. Journey event
locations in the off chain EPCIS export stay business level and
coarse for the same reason. The relayer must apply the same rule
before it calls `recordScan`. See also `PRIVACY.md`.

## What lives on chain, and what does not

Only the hash goes on chain. The full birth record stays off chain as
portable JSON, in `data/examples.json` and in the producer export. The
contract stores, per unit:

1. GTIN, serial, batch, expiry, maker address, and registered time.
2. `productHash`, the keccak256 hash of the canonical birth record JSON.
3. The maker signature over the birth message, and the signer it recovers to.
4. Scan count, concealed code state, and deactivated state.
5. Journey events, in EPCIS 2.0 shape, what, when, where, and how.

A shopper page recomputes the hash from the off chain JSON and compares
it with the hash on chain. If they match, the data was not changed after
registration. If they differ, the record is not trusted.

## Network

Polygon Amoy is the public testnet for Polygon PoS. It replaces the old
Mumbai testnet. Chain id is 80002. The gas token is POL. Test POL is
free from a faucet, and has no real value.

| Setting | Value |
| --- | --- |
| Network name | Polygon Amoy |
| Chain id | 80002 |
| Currency | POL |
| Public RPC | https://rpc-amoy.polygon.technology/ |
| Backup RPC | https://polygon-amoy-bor-rpc.publicnode.com |
| Explorer | https://amoy.polygonscan.com/ |
| Faucet | https://faucet.polygon.technology |

Note: one public check in December 2026 found the official RPC host
unresponsive at that moment, so the backup RPC is listed here as well.
If the first RPC does not answer, use the backup in `.env`.

## Wallet

Use a fresh test wallet, made only for Amoy. Never reuse a wallet that
holds real funds, and never put a real private key in this repo, in a
chat message, or in a screenshot.

1. Make a new wallet in MetaMask or with `ethers.Wallet.createRandom()`.
2. Copy the address, not the private key.
3. Keep the private key in `.env` on your own machine only. `.env` is
   ignored by git, and `.env.example` holds placeholders only.

## Free test POL

1. Open https://faucet.polygon.technology
2. Select network Amoy and token POL.
3. Paste your test wallet address and submit.
4. The faucet sends a small amount of test POL within a short time.
   That is enough for many test deploys, because Amoy gas is cheap.
5. If the official faucet is slow, the Alchemy Amoy faucet is a second
   option at https://www.alchemy.com/faucets/polygon-amoy

## Install, compile, deploy

All commands run from the repo root, and cost nothing but time.

```sh
npm install
npm run compile
npm run test
```

Compile writes `build/ProductRegistry.json` with the ABI and the
bytecode. Test checks the GTIN rule, the serial key, and the sign and
recover round trip, and checks that the compiled contract holds every
function and event this doc promises.

Deploy, after the `.env` file is filled in:

```sh
cp .env.example .env
# fill in AMOY_RPC_URL and PRIVATE_KEY in .env, test wallet only
npm run deploy
```

The deploy script checks the chain id is 80002 before it sends
anything, checks the deployer balance, deploys `ProductRegistry`,
adds the deployer as an approved maker, and writes the contract
address to `deployments/amoy.json`. It prints the explorer link for
the new contract. Nothing in this repo deploys on its own. A human
runs the deploy, with a funded test wallet.

## Register the demo products

After deploy, register the two demo products from `data/examples.json`:

```sh
npm run register-demo
```

For each unit the script builds the canonical birth record JSON,
hashes it with keccak256, signs the birth message with the maker
wallet, and calls `registerProduct` on chain. It registers
`HON2026A001` (Wildflower Honey 500g, GTIN 09506000134352, batch
HON2026A) and `OLV2026B001` (Cold Pressed Olive Oil 750ml, GTIN
09506000134369, batch OLV2026B). It prints the transaction hash and
the explorer link for each one.

## Live deployment, v0.4

Deployed 8 December 2026, deploy tx `0x99e627fe22a8b95e2139ccfe6c83d7fba8eb96c7634ff3f44508d5719629efe5`, block 54910329, gas used 4,821,746. Deployed with maxFee 60 gwei and priority fee 25 gwei because the default fee made the deploy cost 0.432 POL, above the deployer balance of 0.3178 POL. Balance after deploy was 0.0407 POL. Source of truth for the address is
`deployments/amoy.json`. The v0.3 contract is kept as the previous
contract in that file, for reference. The scan page and the producer
tool both point at the v0.4 contract.

| Item | Value |
| --- | --- |
| Contract | `ProductRegistry` v0.4 at `0x98d1A32A550dFA85584F537dF4b60a1bB88c01d9` |
| Explorer | https://amoy.polygonscan.com/address/0x98d1A32A550dFA85584F537dF4b60a1bB88c01d9 |
| Chain | Polygon Amoy, chain id 80002 |
| Deployer and maker | `0x359AB59569B50AA28346D5404CeeAfDF4B626c87` |
| Maker added | tx `0xcffa867caba0976d212c1e208df59d692a546763cd5ddae00b15da24b0af64f0` |
| Previous contract, v0.2 | `0xA1DA8f0690d9E0596cE5558d8479592BADf3c361` |
| Live test maker | `0x7D1FBFbf7c51Ff204B12f3cE1Ffb8e980Fe410c6`, open maker, registered tx `0x2241055aa9a9eb513fcabdce16b95d231c4c992fefc330aed9aa478de4cd1dfb`, block 54908905 |
| Live test batch | 3 units, batch LIVE2026A, serials TESTHONEJDRT3H3WFVT5G50C, TESTHONEA2CRS4WGZTC3LOOP, TESTHONE7AP81ME13HMXRDYN, registerBatch tx `0xc43fe1c8ca0e0b0cdd4058085fd2b64e3e345f0643d04ccaf55ac81046b2a15a`, block 54908911 |

Live test notes: the first live test attempt funded a fresh maker with
only 0.05 test POL, and the batch of 3 units cost about 0.11 POL in
gas at that moment, so it ran out of gas. Funding the maker with 0.2
test POL fixed it. A producer registering a batch on Amoy should
hold at least 0.2 test POL. Gas on mainnet will be different, and
will be real money, so batch size and gas price matter there.

## How a producer registers a real product, live

1. Open `producer.html`, connect a wallet with MetaMask, and switch
   to Polygon Amoy, chain id 80002. The page does this for you.
2. Register as a maker with your maker name. This calls
   `registerMaker` on chain. You are an open maker until the owner
   verifies you with `verifyMaker`. The scan page shows open makers
   as Open maker and owner approved makers as Verified maker.
3. Fill in the product, GTIN, batch, produced date, expiry date, and
   lab result. Company prefix and product prefix stay fixed per maker
   and per product.
4. Generate serials. Each serial is wallet style, 24 characters,
   company prefix plus product prefix plus 12 random characters plus
   a 4 character checksum, verified before registration.
5. Sign each birth record in your wallet and register the whole
   batch in one `registerBatch` transaction, up to 20 units per
   transaction. The page shows the transaction hash and the explorer
   link, then the printable QR labels.
6. Download the record as JSON and keep it safe. The hash of that
   JSON is what is stored on chain. Print the labels, stick one on
   each unit, and shoppers can scan them live at once.

## v0.4 verified maker system, deployed live

The hole v0.4 closes: in v0.3 any producer could self register as
an open maker, so a scammer could register first with a real company
name, a real GTIN, and a real looking product, then generate serials
for fake jars. The chain proves who signed a record, not that the
signer is the real company. Prefix uniqueness does not help if the
scammer got there first. v0.4 fixes this with verification before
trust, not after.

### The four levels

| Level | Name | What it means | What it allows |
| --- | --- | --- | --- |
| 0 | Unverified | Self registered, no evidence checked. | Test only. Products show Amber, never Green, in Live mode. |
| 1 | Pending | Evidence submitted, waiting for human review. | Products show Amber, never Green. |
| 2 | Verified | Business registration plus GS1 company prefix plus company domain checked by a human reviewer. | Products can show Green. |
| 3 | Certified | Verified plus a lab attestation on file. | Green with a Certified badge. |

The level is set on chain in `makerLevel`, and is read with
`makerVerificationLevel(maker)` or `getMakerVerification(maker)`,
which also returns the evidence hash, the verification date, the
lab attestation hash, and whether the maker was deactivated.
`getMakerProfile(maker)` returns the company prefix, domain, GS1
company prefix, and business registration number. `getMakers()`
lists every registered maker, and `makers.html` reads it with free
view calls only, so anyone can see the public list.

### Evidence required for each level

- Level 1, Pending: the maker submits an evidence pack from
  `producer.html`. The page asks for company legal name, business
  registration number, GS1 company prefix, company domain, and a
  company email from that domain. The maker attaches the business
  certificate and the GS1 certificate. The files are hashed in the
  browser with SHA 256, the pack is built as JSON, and only its
  keccak256 hash goes on chain, through `requestVerification` or
  `submitVerificationEvidence`. The files themselves never go on
  chain, and never leave the maker's browser unless the maker
  downloads the pack and sends it to a reviewer.
- Level 2, Verified: a human reviewer checks the evidence pack,
  the business registration, the GS1 certificate, and that the
  email comes from the company domain. The owner then calls
  `verifyMaker(maker)` on chain. `addMaker` still exists for the
  owner, and marks the maker Verified at once.
- Level 3, Certified: after a lab attests the product, the owner
  calls `certifyMaker(maker, labAttestationHash)` with the hash of
  the lab attestation. The scan page shows the Certified badge
  and notes the lab attestation.

### Prefix claim and dispute

A company prefix is not first come, first served. To claim one, a
maker calls `claimCompanyPrefix(companyPrefix, gs1Prefix,
domainProofHash, gs1ProofHash)`, with hashes that prove control of
the company domain and a GS1 certificate. The contract stores the
prefix owner in `prefixOwner`, and rejects a second claim for the
same prefix. `claimPrefix(companyPrefix, proofHash)` lets a real
company file a claim against a squatter, with a hash of its
trademark and GS1 proof. The owner resolves it with
`disputePrefix(companyPrefix, upheld)`. If the dispute is upheld,
the prefix moves to the claimant, the squatter maker is
deactivated with `deactivateMaker`, and every product the squatter
registered is deactivated too, so their scans show Red, Maker
deactivated after a claim. If the dispute is rejected, the prefix
stays with the current owner. Every step emits an event:
`PrefixClaimed`, `PrefixClaimFiled`, `PrefixDisputeResolved`, and
`MakerDeactivated`.

### Scan verdict table by level

| Case | Verdict |
| --- | --- |
| Bad checksum | Red, before any chain call. |
| Unknown serial | Red, Not registered on TrueOrigin. |
| Chain cannot be reached | Red, Chain could not be reached, not a verdict. |
| Maker deactivated after a claim | Red, Maker deactivated after a claim. |
| Product deactivated, or concealed code already used | Red. |
| Signature mismatch, or hash mismatch | Red. |
| First use, Verified maker | Green, Authentic, first use, with a Verified note. |
| First use, Certified maker | Green, with a Certified badge and lab attestation note. |
| First use, Pending maker | Amber, Pending verification. |
| First use, Unverified maker | Amber, Unverified producer, check with the company directly, never a full Green. |
| Scanned before on chain, Verified or Certified maker | Amber, Scanned before. |
| Scanned before on chain, Unverified or Pending maker | Amber, with the Unverified or Pending warning. |

A product registered by an Unverified maker is marked on chain
with `productVerificationLevel`, so the level at registration is
kept even if the maker is verified later. Every v0.3 function
keeps its exact signature and return shape, so the live v0.4 site
and its tests keep working against the v0.4 contract. The
verification level is exposed by new functions, not by changing
`makerInfo`.

### Honest limit

Verification is human at first. A determined scammer with fake
papers could still pass a first check. That is why the public
makers list exists, why shoppers can report a fake from the scan
page, and why a proven fake leads to deactivation. The blockchain
proves the record was not changed after it was written.
Verification proves who made it in the first place.

### Deploy step, v0.4, done 2026-12-08

v0.4 is deployed live at `0x98d1A32A550dFA85584F537dF4b60a1bB88c01d9`, deploy tx `0x99e627fe22a8b95e2139ccfe6c83d7fba8eb96c7634ff3f44508d5719629efe5`, block 54910329. The default gas price made the deploy cost 0.432 POL, above the deployer balance of 0.3178 POL, so it was deployed with maxFee 60 gwei and priority fee 25 gwei, the minimum tip the RPC accepts. Actual cost was about 0.277 POL. Balance after deploy was 0.0407 POL.

The on chain verification test, `node scripts/register-verify-test.mjs`, is BLOCKED on test POL. It needs 0.4 test POL to fund two fresh makers with 0.2 each, and the deployer holds 0.0407 test POL. It was run and failed at the first funding step with insufficient funds, nothing was spent. Get more free test POL from the Polygon faucet first, then run the test.

Steps 1 to 4 of the original deploy plan are done: balance checked, `npm run deploy` run, contract address updated in `verify.js`, `producer.html`, `scan.html`, and `makers.html`, tests rerun, then publish to GitHub Pages.

## How a shopper scans live

1. Open `scan.html`, or scan a QR code with a phone camera. Live
   is the default mode. Test mode is demo data only, and is clearly
   marked, with a toggle.
2. The page checks the wallet style checksum first, then queries
   the live contract with free view calls, no wallet and no gas.
3. Green means the serial is registered on chain, the signature
   checks out, the hash matches when an off chain record is
   available, the concealed code is unused, and the scan count is
   zero, and, from v0.4, the maker is Verified or Certified. An
   Unverified or Pending maker gives Amber, never Green, even when
   the chain record itself checks out. A maker deactivated after a
   claim gives Red, Maker deactivated after a claim. Amber means
   it was scanned before on chain. Red means it was not registered
   on TrueOrigin, or it was deactivated, or the signature or hash
   does not match, or the concealed code was already used.
4. Unknown serials show Not registered on TrueOrigin, Red, not
   demo data. If the chain cannot be reached, the page says so
   plainly, and does not pretend the product was checked.

## Product data off chain, now and next

In v0.4, as in v0.3, the full birth record JSON lives with the producer. The
producer downloads it from the producer tool, keeps it, and shares
it with a buyer, a lab, or a shop on request. Only its keccak256
hash is stored on chain, in `productHash`, with the GTIN, serial,
batch, expiry, maker address, signature, and signer. The scan page
shows the on chain record even when no off chain JSON is available,
using `getProduct` and `verifyProduct`: maker, signer, batch,
expiry, registered date, scan count, deactivated state, concealed
state, product hash, and serial hash. When an off chain record is
available, for the demo products or for a producer JSON, the page
recomputes the hash and shows Hash matches Yes or No.

What replaces this next is IPFS. The producer JSON will be published
to IPFS, for example with Pinata or web3.storage on a free tier, and
its CID will be stored with the product, either in a journey event
or in a future contract field, so any shopper can fetch the full
record from IPFS by CID and check its hash against the chain, with
no producer server needed. Until then, the producer download is
the off chain store, and the chain is the proof.

## How scan.html reads the contract

Reads are free and need no wallet. The scan page loads ethers.js
from a CDN, pointed at the public Amoy RPC, and calls only view
functions. The flow, in `verify.js`, function `verdictOnChain`, is:

1. Checksum first. For a wallet style serial, recompute the checksum
   locally. A bad checksum is Red at once, before any chain call.
2. GTIN. A chain lookup needs GTIN plus serial. The GTIN comes from
   the scanned GS1 Digital Link, or from the demo data for a known
   serial. Without a GTIN the page falls back to demo data and says
   why.
3. `isSerialUsed(gtin, serial)` to check the serial exists on chain,
   with its scan count and concealed code state.
4. `getProduct(gtin, serial)` for batch, expiry, maker, signer,
   product hash, deactivated state, and scan count.
5. `getEvents(gtin, serial)` for journey events stored on chain.
   Register demo stored no events on chain, so the page shows the
   journey from the off chain demo record instead, and says so.
6. `verifyProduct(gtin, serial, expectedHash)` where the expected
   hash is the keccak256 of the canonical off chain birth record,
   recomputed in the browser. This checks the record exists, the
   hash matches, and the signature recovers to the maker. When no
   off chain record is available, the hash check is skipped and the
   page says the hash was not checked.

The verdict stays the same as v0.1, but the facts now come from the
chain, not from one browser:

1. Green: the record exists, the hash matches, the signature is good,
   the serial is not deactivated, the concealed code is unused, and
   the scan count is zero.
2. Amber: the record is good, but the scan count is above zero. The
   page shows the on chain count.
3. Red: the serial was never registered, the hash does not match, the
   signature does not recover to the maker, the serial is deactivated,
   or the concealed code was already used.

When the serial is not on chain, the page falls back to the local
demo data and labels the result "Demo, not on chain". When the RPC
cannot be reached, or the ethers library does not load, the page
falls back the same way and shows the reason. It never fails
silently. The page does not record scans on chain: a second check
of an on chain serial still shows the on chain verdict, and the
local browser scan log is shown separately as local only.

`recordScan` is a write, so it needs gas. A shopper has no wallet,
so the live page will not ask the shopper to pay. Scans will be
recorded by a relayer, or batched by the producer tool, in a later
step. Until then, reads give the verdict, and the on chain scan
count grows only when a signed caller records a scan.

## Serials, wallet style

Serials work like wallet addresses, so they can never run out and
stay verifiable. One string, 24 characters, no separators in
storage: 4 company prefix, fixed per company at maker onboarding,
plus 4 product prefix, fixed per product and tied to the GTIN, plus
12 crypto random characters from the full alphanumeric set, A to Z
plus 0 to 9, 36 characters, plus a 4 character checksum from the
SHA 256 hash of the first 20 characters. The random part alone
gives 36 to the power 12 combinations, which is
4738381338321616896, about 4.7 quintillion, per company plus
product prefix, about 4 times larger than the old 32 character
set. Any finite serial space can in theory run out, but this one
will not run out in practice, the same way wallet addresses are
finite but never run out in practice. A new company or product
prefix opens a fresh space of the same size, and the random part
can be extended to 16 characters later if ever needed. The full
spec, with two worked examples, is in `docs/ARCHITECTURE.md`.

The contract accepts serial strings up to 32 characters, stores
the keccak256 hash of the full serial on each product, and rejects
a duplicate serial, so a collision can never be registered twice.
The contract does not recompute the checksum. The off chain
registration flow checks the checksum first, in the producer tool
and in `scripts/register-demo.mjs`, before any transaction is sent.
Legacy serials such as HON2026A001 have no checksum and are still
accepted, they verify by ledger lookup only.

## Canonical birth record

The product hash is keccak256 of one exact JSON shape, with fixed
key order: gtin, serial, product, maker, makerLocation, batch,
produced, expiry, labResult, certificates. The helper is
`scripts/canonical.mjs`. It is a subset of the v0.1 birth record in
`core/identity.js`, with the same field names, but no link and no
createdAt, because both are derived or not reproducible. Any reader
that builds the same JSON gets the same hash, and the chain check
passes. Any reader that changes a field gets a different hash, and
the chain check fails.

## Signing, step by step

The maker signs one message per unit. The message is:

```text
keccak256(gtin, serial, productHash, batch, expiry, contract, chainId)
```

packed exactly as Solidity `abi.encode` encodes it, with chain
id 80002 and the deployed contract address inside. The signature is
made with `signMessage`, which adds the Ethereum signed message
prefix, and the contract recovers the signer with `ecrecover` and
checks it equals the caller. A signature made for one contract or
one chain cannot be replayed on another, because the contract
address and the chain id are part of the message.

The off chain helper for this is in `test/test.mjs` and in
`scripts/register-demo.mjs`. Both use the same encoding, so a
signature made off chain verifies on chain. The encoding used to
be `abi.encodePacked`; the self-audit changed it to `abi.encode`
because packed encoding can collide when two strings sit next to
each other. That change alters every birth message hash, product
key, and merkle leaf, so it only takes effect on the next deploy.
The live v0.8 contract still uses `abi.encodePacked`, and its
serials stay readable on that contract.

## Security notes

1. This contract is not audited. It is a testnet prototype, for Amoy
   only. Do not deploy it to mainnet, and do not trust it with real
   money or real product claims, until it has a review.
2. In v0.3 any producer can self register as an open maker, and only
   the owner can mark a maker verified, or remove a maker. Only the
   owner can deactivate a whole batch. A maker can register its own
   units, add its own journey events, and deactivate its own units.
   Open makers are shown as open, not verified, so a fake maker
   cannot pretend to be verified. In v0.4 open makers are
   Unverified, level 0, and their products show Amber, never Green,
   in Live mode. Only the owner can verify, certify, or deactivate
   a maker, or resolve a prefix dispute.
3. A ledger cannot prove the first entry was true. It proves the
   entry was not changed after it was written, and it proves who
   signed it. Verified maker onboarding is still a human process,
   outside this contract, and in v0.4 it is checked before trust,
   not after. A determined scammer with fake papers could still
   pass a first check, so shoppers can report a fake, and a proven
   fake leads to deactivation.
4. Do not put a private key, a password, or personal data in a
   record. A birth record is public by design.
5. Testnet state can be reset, and test POL has no value. Treat
   every Amoy record as a demo record.

## Known limits of v0.4

1. Verification is human at first, and a determined scammer with
   fake papers could still pass a first check. The scan page, the
   public makers list, and the report a fake form are the safety
   net, not the proof.
2. The v0.4 contract is bigger than the v0.3 one, and is compiled
   with the optimizer at runs 1 and viaIR, which brings it under
   the contract size limit at 21,971 bytes. It is still not
   audited, and is Amoy testnet only.
3. The evidence pack lives with the maker until a reviewer asks
   for it. There is no shared evidence store yet, so the review
   step is a manual message, not an on chain workflow.
4. `recordScan` is permissionless and needs a gas payer, so the
   shopper scan flow still needs a relayer before scans are recorded
   on chain. From v0.6 the relayer exists, in `relayer/`, and
   records scans and concealed uses on chain when `RELAYER_URL`
   is set in the pages. It is built and tested but not deployed
   yet, and its wallet needs a fresh faucet claim first. Reads
   give the live verdict now, and the on chain scan count grows
   only when the relayer records a scan.
5. The concealed code flow is modelled on chain with a used flag,
   and from v0.5 the producer tool prints a concealed code per
   unit, in the right place for the pack type, Box, Bottle cap,
   or Label scratch, with its hash in the JSON download. From
   v0.6 the relayer records a concealed use on chain when
   `RELAYER_URL` is set, so another shopper sees Already used.
   The relayer is built and tested but not deployed yet, so
   until then the scan page records a concealed use on the
   shopper device only. The hash is not stored on chain, and
   the relayer store holds it.
6. Journey events are stored on chain as text, which costs gas.
   For large volumes, events should move to an off chain EPCIS feed
   with only the event hash on chain.
7. The public RPC is free and rate limited. A busy scan page should
   use a dedicated RPC key, or cache reads.
8. Scan place is free text on chain in v0.4. Callers must pass only
   a coarse region, see "Scan place: coarse region only" above.
   The contract does not enforce it yet.
