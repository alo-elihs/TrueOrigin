# TrueOrigin on chain, v0.3 LIVE, Polygon Amoy

TrueOrigin v0.3 is LIVE, not demo. Any producer can register as a maker, register a real batch on chain, print QR labels, and any shopper can scan them live. The ledger is a smart contract on the Polygon Amoy testnet, so any shopper anywhere can read the same record, the same scan count, and the same signatures. This is still Amoy testnet, not mainnet, until Abass chooses mainnet.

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

## Live deployment, v0.3

Deployed 8 December 2026. Source of truth for the address is
`deployments/amoy.json`. The v0.2 contract is kept as the previous
contract in that file, for reference. The scan page and the producer
tool both point at the v0.3 contract.

| Item | Value |
| --- | --- |
| Contract | `ProductRegistry` v0.3 at `0xf85a2cd23950A0E6aedf310Ffb88cbf9110966b5` |
| Explorer | https://amoy.polygonscan.com/address/0xf85a2cd23950A0E6aedf310Ffb88cbf9110966b5 |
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

## How a shopper scans live

1. Open `scan.html`, or scan a QR code with a phone camera. Live
   is the default mode. Test mode is demo data only, and is clearly
   marked, with a toggle.
2. The page checks the wallet style checksum first, then queries
   the live contract with free view calls, no wallet and no gas.
3. Green means the serial is registered on chain, the signature
   checks out, the hash matches when an off chain record is
   available, the concealed code is unused, and the scan count is
   zero. Amber means it was scanned before on chain. Red means it
   was not registered on TrueOrigin, or it was deactivated, or the
   signature or hash does not match, or the concealed code was
   already used.
4. Unknown serials show Not registered on TrueOrigin, Red, not
   demo data. If the chain cannot be reached, the page says so
   plainly, and does not pretend the product was checked.

## Product data off chain, now and next

For v0.3 the full birth record JSON lives with the producer. The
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

packed exactly as Solidity `abi.encodePacked` packs it, with chain
id 80002 and the deployed contract address inside. The signature is
made with `signMessage`, which adds the Ethereum signed message
prefix, and the contract recovers the signer with `ecrecover` and
checks it equals the caller. A signature made for one contract or
one chain cannot be replayed on another, because the contract
address and the chain id are part of the message.

The off chain helper for this is in `test/test.mjs` and in
`scripts/register-demo.mjs`. Both use the same packing, so a
signature made off chain verifies on chain.

## Security notes

1. This contract is not audited. It is a testnet prototype, for Amoy
   only. Do not deploy it to mainnet, and do not trust it with real
   money or real product claims, until it has a review.
2. In v0.3 any producer can self register as an open maker, and only
   the owner can mark a maker verified, or remove a maker. Only the
   owner can deactivate a whole batch. A maker can register its own
   units, add its own journey events, and deactivate its own units.
   Open makers are shown as open, not verified, so a fake maker
   cannot pretend to be verified.
3. A ledger cannot prove the first entry was true. It proves the
   entry was not changed after it was written, and it proves who
   signed it. Verified maker onboarding is still a human process,
   outside this contract.
4. Do not put a private key, a password, or personal data in a
   record. A birth record is public by design.
5. Testnet state can be reset, and test POL has no value. Treat
   every Amoy record as a demo record.

## Known limits of v0.3

1. `recordScan` is permissionless and needs a gas payer, so the
   shopper scan flow still needs a relayer before scans are recorded
   on chain. Reads give the live verdict now, and the on chain scan
   count grows only when a signed caller records a scan.
2. The concealed code flow is modelled on chain with a used flag,
   but the producer tool does not yet print a concealed code inside
   the pack. That is still a v0.2 follow on.
3. Journey events are stored on chain as text, which costs gas.
   For large volumes, events should move to an off chain EPCIS feed
   with only the event hash on chain.
4. The public RPC is free and rate limited. A busy scan page should
   use a dedicated RPC key, or cache reads.
