# Contracts

`ProductRegistry.sol` is the TrueOrigin on chain registry for v0.2,
Polygon Amoy testnet, chain id 80002. No external dependencies.
Solidity ^0.8.20. ECDSA recovery is implemented inline with `ecrecover`.

Full setup, faucet, deploy, and scan notes are in
[`docs/BLOCKCHAIN.md`](../docs/BLOCKCHAIN.md).

```sh
npm install
npm run compile   # writes build/ProductRegistry.json
npm run test      # GTIN, serial key, sign and recover checks
npm run deploy    # needs .env with a funded Amoy test wallet
```
