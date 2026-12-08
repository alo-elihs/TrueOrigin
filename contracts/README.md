# Contracts

TrueOrigin on chain registry for v0.8, Polygon Amoy testnet, chain id
80002. No external dependencies. Solidity 0.8.39, pinned exactly in
all three contracts and in package.json, so every build uses the
same compiler. The pragma was ^0.8.20 before the self-audit fix;
Slither flagged that range because it allows compilers with known
bugs. ECDSA recovery is implemented inline with `ecrecover`.

Full setup, faucet, deploy, and scan notes are in
[`docs/BLOCKCHAIN.md`](../docs/BLOCKCHAIN.md).

```sh
npm install
npm run compile   # writes build/ProductRegistry.json, build/ProductRegistryViews.json, build/TrueOriginDirectory.json
npm test          # GTIN, serial key, sign and recover checks, merkle tree checks
npm run test:contract  # local chain suite on ganache, no gas, no network
npm run deploy    # needs .env with a funded Amoy test wallet
```

## Three contracts

| Contract | Bytecode | Role |
| --- | --- | --- |
| `ProductRegistry.sol` | 21,461 of 24,576 bytes | Writes: makers, verification, prefixes, disputes, products, batches, scans, merkle roots. Small reads that writes need. |
| `ProductRegistryViews.sol` | 9,731 bytes | Reads only: maker info, verification, prefixes, products, events, batches, scan verdicts. Constructed with the registry address. |
| `TrueOriginDirectory.sol` | 1,599 bytes | Version registry: version number to registry address, so a redeploy never orphans prior serials. |

Reads go to the views contract, writes go to the registry. The scan
page and the relayer call the views contract for `getProduct`,
`verifyProduct`, `isSerialUsed`, `makerInfo`, `getMakers`,
`getMakerVerification`, `getMakerProfile`, `getMakerProducts`,
`productVerificationLevel`, `getPrefixOwner`, `getPrefixClaimRequest`,
`hasConcealedCodeHash`, `getBatchKeys`, and `getEvents`. The registry
keeps the small helpers writes need: `productKey`, `serialHash`,
`birthMessageHash`, `validateGtin`, `validateSerialChecksum`,
`merkleLeaf`, `verifyMerkleProof`, `isAmoy`, plus the count getters
the views contract reads through.

## v0.8 audit fixes

1. **recordScan concealed check.** A concealed check used to set a
   flag with no proof, so anyone could burn a concealed code and
   inflate scan counts. Chosen fix: proof of knowledge. The maker
   stores `sha256(serial "|" code)` at registration, with
   `registerProductWithConcealed`, `registerBatchWithConcealed`, or
   `setConcealedCodeHash`. A concealed check must then go through
   `recordScanWithConcealed` with the 8 character code, and the
   contract verifies the hash before marking anything used. A wrong
   code reverts and changes nothing. Since v0.9.2 there is no legacy
   path left: `recordScan` with `concealedCheck` true always reverts
   with `ConcealedProofRequired`, even for a product with no stored
   hash. Before that fix it burned the flag with no proof for
   hash-less products, and both registration flows registered
   without storing a hash on chain, so the hole was reachable for
   every new product. The producer page wallet flow and the relayer
   now both store the hash on chain at registration, with
   `registerBatchWithConcealed`, and the relayer concealed flow
   calls `recordScanWithConcealed` with the code. A unit registered
   before the fix can still get a hash from its maker with
   `setConcealedCodeHash`, before first use; until then its
   concealed code cannot be checked.
2. **verifyMaker.** It now requires level Pending plus a non-zero
   evidence hash. A maker that never submitted evidence cannot be
   verified. `addMaker` no longer instantly verifies: it only works
   while `bootstrapMode` is on, a test only flag the deploy script
   disables right after setup. Once disabled it cannot be turned
   back on.
3. **Prefix claims.** `claimCompanyPrefix` no longer grants a prefix.
   It files a pending request, and only the owner grants it with
   `approvePrefixClaim`, after checking the GS1 and domain proof off
   chain, or rejects it with `rejectPrefixClaim`. The contract never
   treats a hash as proof by itself, and an invented hash cannot win
   a prefix. The v0.7 automatic checks (GS1, a country company
   registry, domain DNS TXT) are the off chain check the owner runs
   before approving. TrueOrigin is worldwide, every country: the
   Nigeria CAC and UK Companies House checks in v0.7 are examples
   of country registries, not a limit. Where a country has no free
   API, the check falls back to manual human review, never to a
   pass, and never to a rejection just because the country is not
   Nigeria or the UK. The contract itself holds no country rule at
   all: any maker from any country can register, submit evidence,
   and be verified on the same terms.
4. **Disputes.** `disputePrefix` deletes the claim struct on
   resolution, so a second dispute can be filed for the same prefix.
   Since v0.9.2 `claimPrefix` also refuses to overwrite an open
   dispute: before that fix a second filing while one was open
   silently replaced the first claim, so the first claimant lost
   their dispute with no trace.
5. **Batch scope.** Batches are keyed by maker plus batch.
   `deactivateBatch` and `getBatchKeys` now take the maker address,
   so a batch recall can no longer touch another maker products
   that share a batch code. This is the one deliberate breaking
   change in v0.8.
6. **Maker deactivation.** O(1). Deactivating a maker only sets a
   flag. The scan views treat every product of a deactivated maker
   as deactivated, so there is no loop over product keys and no gas
   limit to hit, however many products the maker has.
7. **Serial checksum.** `_register` only accepts 24 character wallet
   serials with a valid checksum, checked on chain with
   `validateSerialChecksum`, the same rule as `core/identity.js`:
   SHA 256 of the first 20 characters, first 4 bytes mapped into
   the 36 character set by modulo 36. Legacy serials already on
   chain, such as HON2026A001, stay readable by ledger lookup, but
   they cannot be newly registered.
8. **Signature malleability.** `_recoverSigner` rejects high-s
   signatures, s must be at most half the secp256k1 curve order.
9. **Continuity and size.** The read only views moved to
   `ProductRegistryViews`, and the dead verification evidence struct
   was removed, which made room without adding code on top. Owner
   transfer is two step (`transferOwnership` then
   `acceptOwnership`), registrations can be paused
   (`pauseRegistrations` / `unpauseRegistrations`), and the
   registry records the contract it replaces in `previousRegistry`.
   Custom errors replaced revert strings, which saved about 8KB.
   No proxy is deployed, and none will be deployed to mainnet.
10. **Batch scale.** `registerMerkleRoot` registers one root for
    thousands of serials in a single transaction. Units are claimed
    on demand with `claimMerkleUnit` and a merkle proof, and each
    claimed unit is registered exactly like `registerProduct`,
    including the signature and serial checksum checks. The leaf is
    `keccak256(gtin, serial, productHash, batch, expiry)`, proofs
    use sorted pairs. `scripts/merkle-batch.mjs` generates the root
    and proofs. `registerBatch` up to 20 is unchanged.

## Worldwide scope

TrueOrigin is for the whole world, every country, not only Nigeria
and the UK. Nothing in these contracts limits a maker, a prefix, a
product, or a scan to any country: there is no country field, no
country allowlist, and no country check on chain. Verification is
the same for every maker everywhere: submit evidence, wait for
review, and the owner verifies only after the evidence is checked.
Where a country has no free company registry API, the check falls
back to manual human review, never to an automatic pass, and never
to a rejection just because the country is not Nigeria or the UK.
A maker from a country with no free registry API is reviewed by a
human on the same terms as any other maker.

## Migration and version registry

A redeploy does not orphan prior serials. Each registry version is
recorded once in `TrueOriginDirectory` (`setRegistry`, version 4 is
v0.4, version 8 is v0.8), and each registry records the one it
replaces in `previousRegistry`. The scan page looks up the version it
needs in the directory: serials registered on v0.4 stay readable on
the v0.4 contract at its recorded address, serials registered on
v0.8 stay readable on the v0.8 contract. A version can only be
recorded once, so an old address can never be overwritten by
mistake. The deploy script records v0.4 and v0.8 in the directory
automatically.

## Owner and multisig, required before mainnet

The owner is a single key on testnet. That is not safe for mainnet:
one lost or stolen key loses the registry. Before mainnet, transfer
ownership to a multisig. Exact next step for Abass:

1. Create a second key. In MetaMask, create a second account, or
   make a fresh wallet with `node -e "console.log(require('ethers').Wallet.createRandom().address)"` and write
   down its seed phrase on paper, never in a file or chat. This is
   the second owner key. Keep the deployer key as the first.
2. Go to https://app.safe.global, connect with the deployer key,
   create a Safe on Polygon, add both keys as owners, set the
   threshold to 2 of 2, so both keys must sign every owner action.
3. From the deployer key, call `transferOwnership(<Safe address>)`
   on the registry, then open the Safe and call `acceptOwnership`
   from the Safe. Do the same on the views contract if it ever
   gains an owner, and on the directory with its
   `transferOwnership`.
4. Never deploy to mainnet while the owner is a single key. The
   contract does not enforce this; the deploy checklist does.

## Errors

v0.8 uses custom errors instead of revert strings, to fit under the
24KB limit. `NotOwner`, `NotMaker`, `MakerIsDeactivated`,
`NotMakerOrOwner`, `NotPendingOwner`, `EmptyValue`, `ValueTooLong`,
`InvalidCompanyPrefix`, `InvalidGtin`, `InvalidSerial`,
`InvalidConcealedCode`, `InvalidSignature`, `SignatureMismatch`,
`AlreadyExists`, `NotFound`, `InvalidState`, `Paused`, `Expired`,
`BatchError`, `ProofMismatch`, `NoConcealedHash`,
`ConcealedProofRequired`, `ProductIsDeactivated`, `ZeroAddress`.
Ethers decodes them from the ABI; the error name says what went
wrong and the call says where.
