# TrueOrigin relayer deploy guide

Deploy the relayer Worker in under 10 minutes, free, with your own Cloudflare account. No card, no real money, Amoy testnet only. This guide does not create the account for you and does not deploy anything by itself. You run each step below.

## What you need

* A free Cloudflare account at https://dash.cloudflare.com, no card needed.
* Node.js on your own machine, plus Wrangler, the Cloudflare command line tool.
* This repo, checked out on your machine, at the repo root.
* Test POL for Wallet B, the relayer wallet: `0xF9e02721bB31c51830055d24acfc8E9Ef658A8d3`. At least 1.0 POL.
* The four secrets listed in step 5. Never put a secret in code, in `wrangler.toml`, in GitHub, or in a chat.

## Step 1. Fund Wallet B, free

1. Open https://faucet.polygon.technology, pick Amoy, POL.
2. Paste Wallet B, `0xF9e02721bB31c51830055d24acfc8E9Ef658A8d3`, and claim at least 1.0 POL.
3. If the faucet refuses, wait a day and try again. Never buy POL. The relayer only ever spends test POL, and the daily spend cap is 1.0 POL.
4. Check the balance on Amoy Polygonscan before you go on: https://amoy.polygonscan.com/address/0xF9e02721bB31c51830055d24acfc8E9Ef658A8d3

## Step 2. Install Wrangler and sign in

```sh
npm install -g wrangler
npx wrangler login
```

Follow the browser sign in. This links Wrangler to the Cloudflare account you just made.

## Step 3. Make the KV namespace

From the repo root:

```sh
npx wrangler kv namespace create RELAYER_KV
```

Copy the id it prints. Without KV the Worker forgets producer wallets, concealed hashes, rate limits, spend, and auth nonces between requests.

## Step 4. Create wrangler.toml

There is no `wrangler.toml` in the repo yet. Create one at the repo root with this content, pasting your KV id from step 3. Note the contract address is the live v0.8 registry.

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

Leave `RELAYER_APPROVED_DOMAINS` empty. An empty list refuses nothing, v0.8.1. A producer domain is approved automatically when its maker is Verified or Certified on chain, the domain matches the maker profile domain on chain, and the automatic checks do not fail. Do not add a domain here and do not redeploy per producer.

## Step 5. Set the four secrets

Run each command from the repo root. Wrangler asks you to paste the value, and it stores the value at Cloudflare, never in the repo.

```sh
npx wrangler secret put RELAYER_PRIVATE_KEY
npx wrangler secret put RELAYER_STORE_KEY
npx wrangler secret put COMPANIES_HOUSE_KEY
npx wrangler secret put RELAYER_OPERATOR_KEY
```

What each secret is, and where to get it:

* `RELAYER_PRIVATE_KEY`: the private key of Wallet B, the relayer wallet. Take it from your own local `.env.wallets2` file on your machine. Never print it, never paste it anywhere except the Wrangler prompt, never commit it.
* `RELAYER_STORE_KEY`: the key that encrypts the producer store. Generate one first, then paste it:
  ```sh
  npm run relayer:keygen
  ```
  Keep a copy in a safe place outside the repo. Losing it loses the producer wallets.
* `COMPANIES_HOUSE_KEY`: a free Companies House REST API key, from https://developer.company-information.service.gov.uk, no card. It is server side only. Without it the UK registry check stays manual, never a pass.
* `RELAYER_OPERATOR_KEY`: invent a long random string of your own, letters and numbers, at least 32 characters. It guards the review queue and the lab registry, and it is sent in the JSON body as `operatorKey`.

## Step 6. Deploy

From the repo root:

```sh
npx wrangler deploy
```

Wrangler prints the Worker URL, like `https://trueorigin-relayer.<your name>.workers.dev`. Copy it.

## Step 7. Check health

Open the Worker URL in a browser, or run:

```sh
curl https://trueorigin-relayer.<your name>.workers.dev
```

A healthy Worker returns JSON with service `trueorigin-relayer`, version `0.8.0`, chain id `80002`, the contract address `0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7`, `approvedDomains` of `"automatic"`, `spendTodayPol` of `0.0`, and `dailySpendCapPol` of `1.0` on a fresh deploy.

## Step 8. Point the site at the Worker

In `producer.html` find this line near the top of the inline script and paste your Worker URL, with no trailing slash:

```js
var RELAYER_URL = "https://trueorigin-relayer.<your name>.workers.dev";
```

Do the same in `scan.html`, same variable name, same URL. Then publish both pages to GitHub Pages. Until then `RELAYER_URL` is empty and both pages say the relayer is not live yet, and they fall back to the wallet path and the local device record. If you also want future config regenerations to stay in sync, set `relayerUrl` in `VERSION.json` to the same URL and run `npm run generate-config`.

## If health fails

Work through this list in order:

1. Run `npx wrangler secret list` and check all four secrets are set. A missing `RELAYER_PRIVATE_KEY` makes the Worker refuse to start.
2. Run `npx wrangler tail` in one terminal, then open the Worker URL again, and read the live error in the log.
3. Check the KV id in `wrangler.toml` matches the id from step 3, then deploy again.
4. Check Wallet B holds at least 1.0 POL on Amoy Polygonscan, and that the `RELAYER_PRIVATE_KEY` you set belongs to Wallet B.
5. Check the contract address in `wrangler.toml` is the v0.8 address above, and the RPC URL is reachable.
6. Deploy again with `npx wrangler deploy` and recheck health. If it still fails, copy the exact error from `npx wrangler tail` and ask for help with that error text, never with a private key.

## Running costs and limits

Free tier, no card. Cloudflare free plan includes a daily request allowance, about 100,000 requests a day at the time of writing, far more than a test relayer needs. Amoy test POL is free from the faucet. The relayer caps itself at 1.0 test POL a day, 0.2 test POL per batch, plus 0.05 test POL to create a maker. Watch the Wallet B balance on Amoy Polygonscan and top it up free from the faucet when it runs low.
