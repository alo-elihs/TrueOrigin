# TrueOrigin on chain, v0.2, Polygon Amoy

This is the real chain version of TrueOrigin. The demo in v0.1 kept the
ledger in one browser. In v0.2 the ledger is a smart contract on the
Polygon Amoy testnet, so any shopper anywhere can read the same record,
the same scan count, and the same signatures.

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

## Live deployment

Deployed on 8 December 2026. Source of truth for the address is
`deployments/amoy.json`.

| Item | Value |
| --- | --- |
| Contract | `ProductRegistry` at `0xA1DA8f0690d9E0596cE5558d8479592BADf3c361` |
| Explorer | https://amoy.polygonscan.com/address/0xA1DA8f0690d9E0596cE5558d8479592BADf3c361 |
| Chain | Polygon Amoy, chain id 80002 |
| Deployer and maker | `0x359AB59569B50AA28346D5404CeeAfDF4B626c87` |
| Maker added | tx `0x7fb92978fa01411ca61b774ab739211a77be112ddb69497c675b42adf70719e2` |
| HON2026A001 registered | block 54907744, tx `0xd00cfb96c39384fb560176de62b0ce2470f3808ae10f1f76f33fe718293e00e2` |
| OLV2026B001 registered | block 54907749, tx `0xe9e893c4dced81dfdd83e71f1b1ff761407a9b1a7819535bf49cdabac258dfb2` |

The default Amoy RPC was unreachable from the build machine, so the
deploy used the backup RPC
`https://polygon-amoy-bor-rpc.publicnode.com`, saved in the local
`.env`. The scan page tries that RPC first, then the official RPC.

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
2. Only the owner can approve or remove makers, and only the owner
   can deactivate a whole batch. A maker can register its own units,
   add its own journey events, and deactivate its own units.
3. A ledger cannot prove the first entry was true. It proves the
   entry was not changed after it was written, and it proves who
   signed it. Verified maker onboarding is still a human process,
   outside this contract.
4. Do not put a private key, a password, or personal data in a
   record. A birth record is public by design.
5. Testnet state can be reset, and test POL has no value. Treat
   every Amoy record as a demo record.

## Known limits of v0.2

1. `recordScan` is permissionless and needs a gas payer, so the
   shopper scan flow still needs a relayer before it is fully live.
2. The concealed code flow is modelled on chain with a used flag,
   but the producer tool does not yet print a concealed code inside
   the pack. That is still a v0.2 follow on.
3. Journey events are stored on chain as text, which costs gas.
   For large volumes, events should move to an off chain EPCIS feed
   with only the event hash on chain.
4. The public RPC is free and rate limited. A busy scan page should
   use a dedicated RPC key, or cache reads.
