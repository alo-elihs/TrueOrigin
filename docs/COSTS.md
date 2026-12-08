# TrueOrigin costs, measured, v0.8

All figures in this file are estimates, dated 8 December 2026. Nothing
here is a quote. Gas prices and the POL price move block by block, so
recompute before any mainnet decision. Nothing is spent without Abass
saying yes to the exact amount first. On the Amoy testnet everything
below costs zero real money: test POL is free from the faucet.

## Formula

Fee in POL = gas used x gas price in gwei x 10 to the power minus 9.
Fee in USD = fee in POL x POL price in USD.

## Inputs, with dates and sources

| Input | Value used | Date and source |
| --- | --- | --- |
| Contract deploy gas used | 4,821,746 gas | Measured on Amoy, 8 Dec 2026, deploy tx `0x99e627fe22a8b95e2139ccfe6c83d7fba8eb96c7634ff3f44508d5719629efe5`, block 54910329. See `docs/BLOCKCHAIN.md`. |
| Batch gas used, 3 units | About 1,830,000 gas, derived | Derived, not read off a receipt: the live test batch of 3 units cost about 0.11 POL on Amoy at a 60 gwei max fee, so 0.11 / 60 x 10 to the power 9 is about 1.83 million gas. Approximate. See `docs/BLOCKCHAIN.md`, live test notes. |
| Polygon mainnet gas price | 275 gwei, standard | 8 Dec 2026: Polygonscan gas tracker 274.542 gwei standard, base 244.448, priority 30.094, read 1 Dec 2026; GlyphTools live read 275 gwei, base 250, priority 25, 8 Dec 2026 08:53 UTC; polygon-explorer.org 275 to 279 gwei, 3 Dec 2026. Range used below: 275 to 325 gwei. |
| POL price | $0.061 | 8 Dec 2026: CoinGecko via market data, about $0.060 to $0.061 on 8 Dec 2026, after $0.075 on 1 Dec and $0.059 on 5 Dec. |
| Amoy gas price at deploy | About 57 gwei effective | Measured: deploy cost about 0.277 POL for 4,821,746 gas. Deployed with max fee 60 gwei and priority fee 25 gwei. |

## Mainnet gas estimates, at 275 gwei and POL $0.061

| Item | Gas | Fee in POL | Fee in USD |
| --- | --- | --- | --- |
| Deploy the contract, one off | 4,821,746 | 1.326 | $0.081 |
| Register a batch, 3 units | About 1,830,000 | About 0.504 | About $0.031 |
| Register a batch, per unit, 3 unit batch | About 610,000 | About 0.168 | About $0.010 |

At the top of the range, 325 gwei: deploy 1.567 POL, $0.096; a 3 unit
batch 0.596 POL, $0.036; per unit $0.012.

## What is NOT in the table, and why

`registerMaker`, `recordScan`, `addEvent`, `use-concealed`, and a
20 unit batch were never measured on Amoy, so no figure is given for
them here. Do not quote a number for them until someone measures the
gas on Amoy and writes the receipt here. The old line that a batch
costs about a cent is retired: the measured mainnet estimate for a
3 unit batch is about $0.031, roughly three times that guess, and a
per unit figure depends on batch size, which is unmeasured at 20
units. A 1,000 unit run at 3 units a batch would be 334 batches at
about $0.031, about $10.30, but that is arithmetic on the 3 unit
figure only, not a measured 1,000 unit cost, because a 20 unit batch
may use less gas per unit. Measure a 20 unit batch before quoting a
per unit price to a producer.

## Amoy testnet actuals, zero real money

| Item | Test POL spent |
| --- | --- |
| Deploy the contract | About 0.277 test POL |
| Register a batch, 3 units | About 0.11 test POL |
| Producer balance to hold before a batch | At least 0.2 test POL |

The deployer wallet held 0.0407 test POL after the deploy. The
on chain verification test is blocked until a fresh faucet claim
tops it up. See `docs/BLOCKCHAIN.md`.

## Free hosting for a start, v0.9, dated 8 December 2026

TrueOrigin starts free, no card, no spending. Every part that
needs hosting, what free hosting it uses, its free limit, and
when it would need paying:

| Part | Free hosting used today | Free limit | When it would need paying |
| --- | --- | --- | --- |
| The site itself | GitHub Pages, free, live at `https://alo-elihs.github.io/TrueOrigin/` | 1 GB storage, 100 GB bandwidth a month, 10 builds an hour on the free tier | A custom domain, $10 to $15 a year, estimate, only if Abass buys one. No custom domain is needed to start. |
| The relayer Worker | Cloudflare Workers, free tier, live at `https://trueorigin-relayer.trueorigin.workers.dev`, account Haybgold@gmail.com, no card | 100,000 requests a day, 10 ms CPU per request on the free tier, KV 1 GB storage, 100,000 reads and 1,000 writes a day | Past 100,000 requests a day, or past the KV free limits, Cloudflare Workers Paid is $5 a month. Nothing is paid until Abass approves the exact amount first. |
| Product record storage, IPFS | Pinata free tier, 1 GB, or web3.storage free tier, with a free key the producer creates, no card | Pinata 1 GB storage, web3.storage free tier as set by the provider at the time | Past the free tier, paid pinning, price set by the provider at the time. No price is quoted here because none is chosen. |
| Product record storage, no key | Free relayer store, Cloudflare Workers KV, through `POST /publish-record`, no key, no account | 100 KB per record, 1,000 records in the store | Past 1,000 records, the operator prunes old records by hand, or the producer publishes to IPFS with a free key instead. No payment. |
| Product record storage, no key and no relayer | Downloadable JSON, kept by the producer, fetched from the site | No limit except the producer keeping the file | Never a payment, but the record is only as available as the producer keeping it. The page says so plainly. |
| The chain | Polygon Amoy testnet, free, test POL free from the faucet | Faucet rate limit, about 1.0 POL per claim per wallet per day | Mainnet gas, see the table above, only after an audit and only after Abass approves the exact amount and timing. Mainnet is the end goal, not a start cost. |
| Company registry checks | Companies House free REST API key, no card, live, plus free DNS over HTTPS and free GS1 checks | Companies House free tier, 600 requests per 5 minutes per key | No paid registry is used. Where a country has no free registry API, the check falls back to manual human review, never to a pass, and never to a rejection just because of the country. |
| Any app | No app is built yet. The site is a web page, free on GitHub Pages, and it works on a phone browser with no install | No app cost | A native app, if one is ever built, would need a store account and hosting, quoted then, never assumed here. |

## The rest of the cost, per year unless stated

| Line | Cost | Notes |
| --- | --- | --- |
| Domain, if one is bought | $10 to $15 a year, estimate | Registrar prices vary. No domain is bought yet, and no custom domain is needed: GitHub Pages hosting is free. |
| Hosting, GitHub Pages | $0 | Static site, free tier. |
| Relayer hosting | $0, Cloudflare Workers free tier, live | The relayer is deployed live, v0.8.1, with automatic domain approval. The relayer also pays gas, so its wallet needs funding: on Amoy that is free test POL, on mainnet it would be real POL at the rates above, per batch. |
| Gas, mainnet | See the table above | Only if and when Abass approves a mainnet deploy. No mainnet deploy is approved. |
| Audit | No quote obtained, $0 spent | The contract is unaudited. A real audit must be quoted by an auditor before any pilot with real producers, and the quote must be approved before it is spent. No audit price is guessed here. |
| GS1 company prefix | Not quoted here | GS1 licence fees vary by country and by the number of products. Check GS1 in the maker's country. A producer without a GS1 prefix can use the free fallback identifier in the proposal, so cost is not a gate. |

## Zero cost testnet rule

The testnet stack costs zero real money: GitHub Pages free, Amoy
testnet free, test POL free from the faucet, no paid service, no
account created for a paid tier. Nothing is to be spent without
stating the exact amount first and getting Abass's yes. That rule
covers the domain, the relayer host, mainnet gas, and the audit.
