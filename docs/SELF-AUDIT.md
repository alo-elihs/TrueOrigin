# TrueOrigin self audit

A pack so Abass can audit the TrueOrigin contracts himself, with no paid
auditor. Read the code, try to break it, write down what you find, and
only then decide about mainnet.

## Read this first

A self audit is not the same as an independent audit, and this pack
does not pretend otherwise. A real brand, retailer, lab, or regulator
may still ask for an independent report before they trust the system,
and a self audit cannot give them that. A self audit finds the
mistakes the builder already knows to look for. An independent
auditor looks for mistakes nobody thought of, and has no interest
in the result. Use this pack to make the contracts as good as they
can be before any outside auditor sees them, and to decide honestly
whether the system is ready for real producers.

## Status of this pack

The fixes in this pack are local only and unreleased. The live
contracts on Polygon Amoy are still v0.8, and nothing in this pack
changes them:

1. ProductRegistry 0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7
2. ProductRegistryViews 0x18e018F13884f6eaaE01ac2b44ac3e2affffEfF1
3. TrueOriginDirectory 0x18AAC3dD7f1b4703042AEE002660dFE989ccfA34

The live directory contract is still named TrueOriginDirectory on
chain. A rename to ScanGenuine was prepared locally on 8 December
2026 and reverted the same day, so the directory contract keeps
the name TrueOriginDirectory. The audited TrueOriginDirectory
only takes effect on the next deploy.

The fixes only take effect on the next deploy, as a new version
recorded in the directory. The old serials stay readable on
the old contract. Do not deploy this pack to mainnet until every
check below passes and the redeploy has been tested on Amoy first.

Contracts: `contracts/ProductRegistry.sol`,
`contracts/ProductRegistryViews.sol`,
`contracts/TrueOriginDirectory.sol`. Solidity 0.8.39, pinned exactly
in all three contracts and in `package.json`. No external
dependencies. 2,011 lines in total across the three contracts.
Version 0.9.2 in `VERSION.json`, `auditStatus` self-audited,
`contractVersion` 0.9.2 pending deploy.

## What this pack already fixed

Five things a paid auditor would have asked for anyway, fixed here
before anyone is paid. Items 1 and 2 are the original pack. Items
3, 4, and 5 are the v0.9.2 self-audit findings, found by doing
check 6 honestly instead of writing the hole down and moving on.

1. Solidity version. The pragma was `^0.8.20`, a range that allows
   compilers with known bugs. It is now `0.8.39`, pinned exactly,
   the same version `solc` in `package.json` installs. Every build
   now uses the same compiler.
2. Hash collisions. Three hashes used `abi.encodePacked` with two
   strings next to each other, where two different inputs can pack
   to the same bytes. They now use `abi.encode`:
   1. `productKey` in `contracts/ProductRegistry.sol`, line 426
   2. `birthMessageHash`, line 454
   3. `merkleLeaf`, line 1080
   The off chain code changed in lockstep, so signatures and merkle
   proofs made off chain still match the contract: a `keccakAbi`
   helper in `scripts/merkle-batch.mjs`, `scripts/register-demo.mjs`,
   `relayer/handler.mjs`, `test/test.mjs`, and `test/relayer.mjs`,
   using standard ABI encoding and then keccak256. Ethers v6 has
   no `solidityKeccak256`, so the helper encodes first with the
   default AbiCoder and then hashes.

This change alters every product key, birth message hash, and
merkle leaf. That is the point, and it is also why it is a breaking
change: serials registered on the live v0.8 contract will not match
the new keys. A redeploy must record the new version in the
directory and keep the old contract readable.

The remaining `abi.encodePacked` uses were left alone on purpose,
because they cannot collide: a fixed length address followed by a
trailing string in `_batchKey`, two fixed 32 byte values in the
merkle pair hash, a single value, the fixed Ethereum signed
message prefix plus a 32 byte hash, and the concealed code hash
which has a `|` separator between the serial and the code.

3. The legacy recordScan path is gone. `recordScan` with
   `concealedCheck` true used to burn the concealed flag with no
   proof for any product with no stored concealed hash, and both
   registration flows, the producer page wallet flow and the
   relayer, registered without storing a hash on chain, so the
   hole was reachable for every new product. Now `recordScan`
   with `concealedCheck` true always reverts with
   `ConcealedProofRequired`, and a concealed check must prove the
   code with `recordScanWithConcealed` against the hash stored on
   chain. Both registration flows now store the hash on chain at
   registration, with `registerBatchWithConcealed`, in
   `producer.html` and in `relayer/handler.mjs` through
   `relayer/chain.mjs`, and the relayer concealed flow calls
   `recordScanWithConcealed` with the code. A unit registered
   before the fix can still get a hash from its maker with
   `setConcealedCodeHash`, before first use. Until then its
   concealed code cannot be checked, and the scan page says so
   instead of treating it as a first use. See check 6 for the full
   decision and the migration path.
4. An open prefix dispute can no longer be overwritten.
   `claimPrefix` used to let a second filing silently replace an
   open dispute, so the first claimant lost their dispute with no
   trace. It now reverts with `InvalidState` while a claim is
   open. A dispute filed after a resolution is still allowed,
   because the claim is deleted when it is resolved. See check 4.
5. Concealed hashes are 0x prefixed before they reach the
   contract. `core/identity.js` returns a concealed code hash as
   plain hex with no `0x` prefix, and ethers v6 rejects plain hex
   for a `bytes32`. The first try at fix 3 failed in the relayer
   test for exactly this reason, with a reverted transaction.
   Both call sites, `producer.html` and `relayer/handler.mjs`,
   now prefix the hash before sending it on chain. The stored
   form stays plain hex, which is what `verifyConcealedCode`
   compares against.

## Step 1. Reproduce the automated pass

Run these in the repo root, in this order, and write down the
numbers. If any number differs from the numbers below, stop and
find out why before you go on.

```sh
npm run compile
node scripts/generate-config.mjs --check
npm test
npm run test:contract
npm run test:relayer
node --test test/chain-live.mjs test/chain-read.mjs test/chain-scan.mjs test/chain-verify.mjs
node scripts/export-epcis.mjs 0 --out /tmp/epcis-smoke.json
```

Results measured on 8 December 2026, after the v0.9.2 fixes in
this pack:

1. Compile clean. ProductRegistry 21,388 bytes, under the 24,576
   byte limit. Views 9,731 bytes. Directory 1,628 bytes. ABI
   entries unchanged at 138, 20, and 13. Config check passes.
2. `npm test` runs every suite in one go, 188 pass, 0 fail.
   Broken down: the six core files, `node --test test/test.mjs
   test/epcis.mjs test/config.mjs test/scan-v08.mjs test/i18n.mjs
   test/verification.mjs`, 104 pass, 0 fail.
3. `npm run test:contract` 16 pass, 0 fail.
4. `npm run test:relayer` 48 pass, 0 fail.
5. Chain suites against live Amoy 20 pass, 0 fail.
6. EPCIS smoke check writes 6 events, no error.
7. Total 188 pass, 0 fail. The v0.9.1 baseline was 185, so the
   v0.9.2 fixes added 3 tests, all passing: one contract test for
   `registerBatchWithConcealed`, and two relayer tests, one for a
   unit with no stored hash and one for a wallet registered batch
   checked against the on chain hash. Two honest notes from the
   fix work: the first try at the hash change used
   `ethers.solidityKeccak256`, which does not exist in ethers v6,
   and the suite failed with `solidityKeccak256 is not a
   function`, fixed with the `keccakAbi` helper above; and the
   first try at storing concealed hashes on chain passed plain
   hex with no `0x` prefix, which ethers v6 rejects for a
   `bytes32`, fixed by prefixing at both call sites, see item 5
   above.

Slither 0.11.6, free, no account. Install the compiler it needs
once, then run one file at a time with the same settings the repo
compiles with, viaIR and optimizer runs 1. Without those flags
Slither fails with stack too deep, because it compiles without
them by default.

```sh
solc-select install 0.8.39
solc-select use 0.8.39
slither contracts/ProductRegistry.sol --exclude-dependencies --solc-args "--via-ir --optimize --optimize-runs 1"
slither contracts/ProductRegistryViews.sol --exclude-dependencies --solc-args "--via-ir --optimize --optimize-runs 1"
slither contracts/TrueOriginDirectory.sol --exclude-dependencies --solc-args "--via-ir --optimize --optimize-runs 1"
```

Slither results after the fixes, 9 findings, all Informational,
no High, Medium, or Low. Re-run 8 December 2026 after the v0.9.2
fixes, same 9 findings, unchanged:

| File | Before | After | What went away |
|---|---|---|---|
| ProductRegistry.sol | 8 | 4 | encodePacked collision x3, Solidity version x1 |
| ProductRegistryViews.sol | 6 | 5 | Solidity version x1 |
| TrueOriginDirectory.sol | 1 | 0 | Solidity version x1 |

What is left, and why each one is accepted for now. If you
disagree with any reason below, fix it and rerun everything.

1. Block timestamp x2, ProductRegistry. `_register` and
   `registerMerkleRoot` compare expiry with `block.timestamp`.
   A miner can move a block time by seconds, not by months, and
   expiry is months or years away, so this cannot turn an expired
   product Green. Accepted.
2. Assembly x2, ProductRegistry, and x1, Views. `validateSerialChecksum`
   reads the serial head with assembly, and `_recoverSigner`
   recovers the signer with assembly. Both already check low s,
   v 27 or 28, and a zero signer. Accepted, but read the assembly
   yourself in check 10 below.
3. Calls in a loop x4, Views. `getMakers`, `getMakerProducts`,
   `_readEvent`, and `getBatchKeys` call the registry inside a
   loop. These are view only reads, no state change, no funds,
   no reentrancy. A very large list could make a read expensive,
   so note it as a scaling limit, not a security hole. Accepted.

## Step 2. Business logic checks

Slither cannot check any of this. This is the real audit. For
each check: read the code it names, try the attack it describes,
and write pass or fail in the sign off table at the end. If a
check fails, do not deploy. Fix it, retest, and rerun this pack.

### Check 1. A fake maker cannot make itself Verified

Read: `registerMaker` line 556, `requestVerification` line 583,
`submitVerificationEvidence` line 608, `verifyMaker` line 789,
all in `contracts/ProductRegistry.sol`. Levels are 0 Unverified,
1 Pending, 2 Verified, 3 Certified, lines 161 to 164.

Try:

1. Register as a new maker. You are Unverified, level 0.
2. Call `verifyMaker` on yourself as a non owner. It must revert,
   because it is owner only.
3. As owner, call `verifyMaker` on a maker with no evidence hash.
   It must revert. The code requires level Pending and an
   evidence hash that is not zero.
4. Submit an evidence hash, move to Pending, and have the owner
   verify you. Only then are you Verified.

What must be true: the hash on chain is only a hash. It proves
nothing by itself. The owner must have checked the business
papers, the GS1 proof, and the domain proof off chain before
calling `verifyMaker`. If the owner verifies without checking,
the contract cannot stop them. That is a process hole, not a
code hole, and the person doing the checking is the control.

Already proved by test `fix 2: verifyMaker needs Pending plus
evidence, and addMaker is bootstrap only`,
`test/contract-v08.mjs` line 330.

### Check 2. The bootstrap backdoor is closed on a live contract

Read: `addMaker` line 828, `disableBootstrap` line 844,
`bootstrapMode` line 132.

Try: on the live Amoy contract, read `bootstrapMode`. It must be
false. Checked 8 December 2026 by a read only call to the live
contract: `bootstrapMode` false, owner
`0xDDD8ddd03AfE9C508c450979BA9bEC63f46526Dc`, the deployer,
registrations not paused. Call `addMaker` on it. It must revert. `addMaker` instantly
verifies a maker and only works while bootstrap is on. The deploy
script must call `disableBootstrap` right after setup, before any
real maker is onboarded. If bootstrap is still on anywhere live,
that is a fail, fix it at once, and never switch it back on.

Already proved by the same test as check 1.

### Check 3. A scammer cannot steal a prefix by registering first

Read: `claimCompanyPrefix` line 628, `approvePrefixClaim`
line 658, `rejectPrefixClaim` line 678.

Try:

1. Claim a prefix with invented proof hashes. It must only file
   a request. It must never grant the prefix.
2. As owner, approve a claim with no request behind it. It must
   revert with NotFound.
3. File two claims for the same prefix while one is open. The
   second must revert.
4. As owner, approve the claim only after checking the GS1 and
   domain proof off chain. The hashes on chain prove nothing on
   their own.

Already proved by test `fix 3: a prefix claim is a request until
the owner approves it`, `test/contract-v08.mjs` line 362.

### Check 4. A real company can take its prefix back

Read: `claimPrefix` line 691, `disputePrefix` line 724,
`deactivateMaker` line 750.

Try:

1. As the real company, file a dispute against a squatter prefix.
2. As owner, uphold it. The prefix must move to you, the
   squatter maker must be deactivated, and every product the
   squatter registered must show Red on scan.
3. File a second dispute for the same prefix later. It must be
   allowed, because the claim is deleted when it is resolved.
4. As owner, reject a dispute. The prefix must stay with its
   owner and the claim must close.

What must be true: the contract cannot check trademark papers,
so the owner judgement is the control again. Write down who
decides a dispute, what proof they ask for, and how long they
have. The review rules in `docs/REVIEW.md` are that process.

v0.9.2 finding, fixed: filing a second dispute while one was
open silently replaced the first claim, so the first claimant
lost their dispute with no trace. `claimPrefix` now reverts
with `InvalidState` while a claim is open. Proved by the new
assertion in the fix 4 test, `test/contract-v08.mjs`.

Already proved by test `fix 4: a dispute can be filed twice for
the same prefix`, `test/contract-v08.mjs` line 400.

### Check 5. A concealed code cannot be reused

Read: `registerProductWithConcealed` line 942,
`registerBatchWithConcealed` line 985,
`setConcealedCodeHash` line 1168,
`recordScanWithConcealed` line 1271.

Try:

1. Register a unit with a concealed code hash. Check with the
   right code once: first use.
2. Check with the same code again: it must record already used,
   and the next scan must show Red.
3. Check with a wrong code: it must revert and change nothing.
4. Try to set the concealed hash after first use: it must revert.

Already proved by tests `fix 1: a concealed check needs proof of
the code, and a wrong code changes nothing`,
`test/contract-v08.mjs` line 201, and `fix 1:
setConcealedCodeHash stores a hash after registration, only
before first use`, line 266.

### Check 6. The old recordScan path, a known hole, removed in v0.9.2

Read: `recordScan` line 1235.

This function used to let anyone call it, and when
`concealedCheck` was true on a product with no stored concealed
hash, it burned the concealed flag with no proof at all. That was
the legacy path, kept for products registered before hashes were
stored. The audit tried it honestly and found the hole was not
legacy only: both live registration flows registered without a
stored hash on chain. The producer page wallet flow called
`registerBatch` and kept the hashes only in the downloaded
record, and the relayer called `chain.registerBatch` and kept the
hashes only in its own store. So every new product was reachable
through the hole, not just old ones.

Decision, made and implemented in v0.9.2: the legacy branch is
removed, not kept. `recordScan` with `concealedCheck` true now
always reverts with `ConcealedProofRequired`, even for a product
with no stored hash. A concealed check must prove the code with
`recordScanWithConcealed`, which checks `sha256(serial "|" code)`
against the hash stored on chain. A plain scan,
`concealedCheck` false, is unchanged, so no live flow that only
counts scans breaks.

The flows that depended on the hole were fixed at the same time,
so the removal does not break a live flow that must be preserved:

1. Producer page wallet flow, `producer.html`: registers with
   `registerBatchWithConcealed` now, storing the hash on chain.
   The hashes are 0x prefixed at the call, because
   `core/identity.js` returns plain hex and ethers v6 rejects
   plain hex for a `bytes32`.
2. Relayer flow, `relayer/handler.mjs` and `relayer/chain.mjs`:
   registers with `registerBatchWithConcealed` now, and the
   concealed flow calls `recordScanWithConcealed` with the code
   instead of `recordScan` with `concealedCheck` true. When the
   relayer has no local hash, because the batch was registered
   through a wallet, it asks the chain whether a hash is stored
   there, and the contract verifies the code against it.
3. Units registered before the fix, with no hash, can still get
   one: the maker calls `setConcealedCodeHash` with the hash from
   the confidential code list for the batch, before first use.
   Until then the concealed code cannot be checked, and the scan
   page says so instead of treating it as a first use, see
   `verify.js`, `detailCannotVerifyConcealed`. Merkle claimed
   units are the same: `claimMerkleUnit` registers with no hash,
   and the maker sets it later with `setConcealedCodeHash`.
4. The demo and live test scripts, `scripts/register-demo.mjs`
   and `scripts/register-live-test.mjs`, still register without a
   hash. They produce no concealed codes, so their units simply
   cannot do a concealed check until the maker sets a hash. That
   is a valid state, not a break.

Proved by the rewritten fix 1 test, `test/contract-v08.mjs`:
a hash-less product now reverts `ConcealedProofRequired` on
`recordScan` with `concealedCheck` true and `NoConcealedHash`
on `recordScanWithConcealed`, the scan count stays 0 and the
flag stays unburned, and after `setConcealedCodeHash` the
concealed check works with proof. Proved in the relayer by two
new tests in `test/relayer.mjs`: a unit with no stored hash gets
409 `no-concealed-hash` and spends no gas, and a wallet
registered batch is verified against the on chain hash with no
relayer store entry. Proved end to end by the new contract test
for `registerBatchWithConcealed`.

### Check 7. Scan counts can be inflated, and that must not matter

Read: `recordScan` line 1235 again.

Anyone can call it, the place is free text, and the scan count
goes up by one each time. Try calling it 10 times as a stranger
and watch the count rise by 10.

What must be true: the scan count is a signal, never a verdict.
The verdict comes from the maker level, the product hash, the
signature, the expiry, and the concealed use. Confirm the scan
page never treats a high scan count as proof a product is real.
If it does anywhere, that is a fail.

### Check 8. An expired product is never Green

Read: the expiry check in `_register` line 1011, the expiry check
in `registerMerkleRoot` line 1114, and `verify.js`
`expiryStatus` line 139 and `applyExpiry` line 157.

Try:

1. Register a product with an expiry in the past. It must revert.
2. Scan an expired product. It must be Red, even when the chain
   record itself checks out.
3. Scan a product expiring within 30 days. A Green must be capped
   to Amber.

Already proved in the scan suite, `test/scan-v08.mjs`, 25 tests.

### Check 9. Deactivation works, and only where it should

Read: `deactivateProduct` line 1310, `deactivateBatch` line 1331,
`deactivateMaker` line 750, `reactivateMaker` line 768, and the
flag check in `_productDeactivated` line 385.

Try:

1. Deactivate one unit. Its scan must go Red.
2. Deactivate a batch. Only that maker batch must go Red, never
   another maker batch with the same batch name.
3. Deactivate a maker with many products. All of them must go Red,
   and it must cost one flag, not a loop over products, so it can
   never run out of gas.
4. Reactivate the maker. It must come back to Pending, level 1,
   not Verified, and a prefix taken away by an upheld dispute
   must not come back with it. The maker must claim a prefix
   again.

Already proved by tests `fix 5`, `fix 6`, and the reinstatement
test, `test/contract-v08.mjs` lines 427, 450, and 488.

### Check 10. Signatures cannot be forged or replayed

Read: `_register` line 1011, `_recoverSigner` line 1369,
`validateSerialChecksum` line 508, `validateGtin` line 479,
`birthMessageHash` line 454.

Try:

1. Register with a signature from a different wallet. It must
   revert.
2. Register with a malleated high s signature. It must revert.
   The code checks low s, v 27 or 28, and a zero signer. Read
   the assembly in `_recoverSigner` yourself and confirm those
   three checks are there.
3. Register with a legacy serial. It must revert, because the on
   chain checksum check rejects it.
4. Register with a GTIN whose check digit is wrong. It must revert.
5. Take a signature made for the Amoy contract and try it on a
   different contract or chain. It must fail, because the contract
   address and the chain id are part of the signed message.

Already proved by tests `fix 8: a malleated high-s signature is
rejected`, `test/contract-v08.mjs` line 176, and the birth
message tests in `test/test.mjs`.

### Check 11. The hash change in this pack, off chain matches on chain

Read: `productKey` line 426, `birthMessageHash` line 454,
`merkleLeaf` line 1080, and the `keccakAbi` helpers named above.

Try: compute a product key, a birth message hash, and a merkle
leaf off chain with the helpers, and read the same values from
the freshly compiled contract. They must match exactly. Then
confirm the old Amoy serials do not match the new keys, and that
this is expected, because the live v0.8 contract still uses the
old packing.

Already proved by the contract suite, which registers products
through the new encoding and reads them back, 15 pass.

### Check 12. Merkle batches cannot smuggle in a forged unit

Read: `merkleLeaf` line 1080, `verifyMerkleProof` line 1094,
`registerMerkleRoot` line 1114, `claimMerkleUnit` line 1143.

Try:

1. Build a root off chain, register it, and claim a unit with a
   good proof. It must work.
2. Claim the same unit twice. It must revert, because the serial
   is already registered.
3. Claim with a tampered leaf or a tampered proof. It must revert.
4. Claim a unit from a different batch. It must revert.

Already proved by test `fix 10: one merkle root covers many
serials, units claim on demand`, `test/contract-v08.mjs`
line 579.

### Check 13. The views never invent a verdict

Read: `ProductRegistryViews.sol`, `getProduct` line 410,
`verifyProduct` line 466, `getMakerVerification` line 281,
`getMakerProfile` line 303, `getMakers` line 324,
`getMakerProducts` line 334, `productVerificationLevel`
line 348, `getPrefixOwner` line 358, `getEvents` line 426,
`isSerialUsed` line 509.

Try: for a known serial, read the product through the views and
through the registry directly. Every field must match. Then
confirm the scan page calls `verifyProduct` with the expected
product hash, so a Green verdict means the off chain record
matches the on chain hash, not just that a serial exists.

Already proved by the regression test at
`test/contract-v08.mjs` line 634 and the chain read suite,
20 pass against live Amoy.

### Check 14. A changed off chain record must be caught

Read: `scripts/canonical.mjs`, `verify.js`, and the relayer
record store in `relayer/handler.mjs`.

Try: take a real birth record, change one letter in it, recompute
its hash, and call `verifyProduct` with the changed hash. It must
return hash matches false, and the scan must never show Green.

What must be true, and what the chain cannot do: the chain proves
the record was not changed after it was written. It does not
prove the first entry was true. A fake maker who writes a lie
about a fake product gets a perfect hash of a lie. The only
thing that makes the first entry trustworthy is the maker
verification in checks 1 and 2, plus the lab attestation for
Certified. If anyone tells you the chain alone proves a product
is real, they are wrong, and this check is the proof.

### Check 15. The relayer cannot verify a maker or spend without limit

Read: `relayer/handler.mjs`, `isDomainAutoApproved` line 249,
`handleRegisterBatch` line 1087, `handleRecordScan` line 1443,
`handleUseConcealed` line 1479, the spend cap lines 475 to 520,
the auth challenge line 760 and bind line 775,
`handleSubmitVerification` line 817, `handleClaimPrefix`
line 872, `handleDisputePrefix` line 947.

Try, against a local relayer server, never against the live
Worker with real funds:

1. A Live batch as an Unverified maker. It must be refused.
2. A Live batch with a domain that does not match the maker
   profile on chain. It must be refused.
3. A Live batch where an automatic check failed. It must be
   refused and recorded for human review.
4. A batch with an email only and no signed challenge. It must
   be refused.
5. A replayed signed challenge. It must be refused.
6. Spending past the daily cap. It must be refused.

What must be true: the relayer never calls `verifyMaker` or
`certifyMaker`. Only the owner does, after human review. The
relayer checks the level, the prefix, the domain, and the
automatic checks, and it pays gas from its own wallet, inside
its daily cap.

Already proved by `test/relayer.mjs`, 48 pass.

### Check 16. Automatic checks never pass on a guess

Read: `verification/checks.mjs`, `runAllChecks` line 1194,
`runFallbackChecks` line 1099, `checkCompanyRegistry` line 750,
`checkDomain` line 920, `checkTrademark` line 1005.

Try: a company that does not exist, a name that does not match
the number, a failed API call, a missing key. Each must come
back manual or fail, never pass. A fail must block a Live batch
and send it to human review. A manual result must never pass
by itself.

Already proved by the verification tests inside `npm test`,
34 tests.

### Check 17. One key owns everything, and that must end before mainnet

Read: the `onlyOwner` modifier line 342,
`transferOwnership` line 863, `acceptOwnership` line 872,
`pauseRegistrations` line 882, and
`TrueOriginDirectory.sol` `transferOwnership` line 62.

Check on live Amoy who the owner is. It is the deployer in
`deployments/amoy.json`, Wallet A, confirmed 8 December 2026 by a
read only call: owner `0xDDD8ddd03AfE9C508c450979BA9bEC63f46526Dc`.
Confirm that one key can
verify, certify, resolve disputes, deactivate makers, pause
registrations, and transfer ownership. That is fine for testnet
and not fine for mainnet.

Before mainnet: transfer ownership to a multisig, write down
who holds each key, and test the multisig on Amoy first. Also
confirm pause works and transfer is two step, so the new owner
must accept before the old owner loses control.

Already proved by test `fix 9: pause blocks registrations,
owner transfer is two step`, `test/contract-v08.mjs` line 517.

### Check 18. A redeploy never orphans old serials

Read: `TrueOriginDirectory.sol`, `setRegistry` line 43,
`latestRegistry` line 56.

Try: record the same version twice. It must revert. Confirm an
old address can never be overwritten by mistake, and that the
scan page can still read old serials on the old contract through
the directory.

Already proved by test `fix 9: previous registry can be set
once, and the directory records versions`,
`test/contract-v08.mjs` line 560.

### Check 19. The contract still fits

Run `npm run compile` and confirm ProductRegistry stays under
24,576 bytes. It is 21,388 bytes now, after the v0.9.2 fixes.
If a fix pushes it over,
the contract will not deploy, and the fix must be split out the
way the views were.

### Check 20. The 9 remaining Slither findings

Read each one in the Slither output from step 1 and write down
whether you accept the reason given there. If you disagree with
any reason, fix it and rerun everything from step 1.

## Step 3. Sign off

Copy this table, fill it in, and keep it with the release. Do
not deploy to mainnet with an empty row. All contract checks below
were proved on a local ganache chain, except checks 2 and 17,
which read the live Amoy contract. A fresh Amoy deploy of the
fixed contracts, retested end to end, is still required before
mainnet, see Before mainnet item 1.

| Check | Pass or fail | Date | Note |
|---|---|---|---|
| 1 Fake maker cannot self verify | Pass | 8 Dec 2026 | Contract test fix 2, local chain. Owner judgement off chain is the control, see check 1. |
| 2 Bootstrap closed on live | Pass | 8 Dec 2026 | Read only call to live Amoy: bootstrapMode false. |
| 3 Prefix cannot be stolen by registering first | Pass | 8 Dec 2026 | Contract test fix 3. Owner judgement off chain is the control. |
| 4 Real company can take its prefix back | Pass | 8 Dec 2026 | Contract test fix 4, plus v0.9.2 fix: an open dispute can no longer be overwritten. |
| 5 Concealed code cannot be reused | Pass | 8 Dec 2026 | Contract test fix 1, both parts. |
| 6 Old recordScan path, decision recorded | Pass | 8 Dec 2026 | Legacy branch REMOVED in v0.9.2, not kept. recordScan with concealedCheck true always reverts. Registration flows now store the hash on chain. Migration path is setConcealedCodeHash before first use. |
| 7 Scan count inflation does not matter | Pass | 8 Dec 2026 | Scan count never grants Green in verify.js; scanCount above 0 caps at Amber. |
| 8 Expired is never Green | Pass | 8 Dec 2026 | Scan suite, 25 tests. Expiry in the past reverts at registration; expired scans Red; expiring soon caps Green at Amber. |
| 9 Deactivation works, only where it should | Pass | 8 Dec 2026 | Contract tests fix 5, fix 6, reinstatement. Deactivation is one flag, O(1). |
| 10 Signatures cannot be forged or replayed | Pass | 8 Dec 2026 | Contract test fix 8, high-s rejected; assembly read and checked: low s, v 27 or 28, zero signer rejected; contract address and chain id in the signed message. |
| 11 Hash change, off chain matches on chain | Pass | 8 Dec 2026 | Contract suite, 16 pass. Old v0.8 serials do not match the new keys, expected; they stay readable on the old contract. |
| 12 Merkle batch cannot smuggle a forged unit | Pass | 8 Dec 2026 | Contract test fix 10. |
| 13 Views never invent a verdict | Pass | 8 Dec 2026 | Regression test, contract suite; chain read suite, 20 pass against live Amoy. |
| 14 Changed off chain record is caught | Pass | 8 Dec 2026 | verifyProduct hash mismatch returns false and the scan never shows Green. The chain cannot prove the first entry was true, see check 14. |
| 15 Relayer cannot verify or overspend | Pass | 8 Dec 2026 | Relayer suite, 48 pass, local mock chain, never the live Worker. Relayer never calls verifyMaker or certifyMaker. |
| 16 Automatic checks never pass on a guess | Pass | 8 Dec 2026 | Verification tests, 34 tests. Fail blocks a Live batch; manual never passes by itself. |
| 17 One key owns everything, multisig planned | Pass with accepted risk | 8 Dec 2026 | Owner confirmed on live Amoy: single key 0xDDD8ddd03AfE9C508c450979BA9bEC63f46526Dc. Fine for testnet. Multisig is still required before mainnet and is NOT done. |
| 18 Redeploy never orphans old serials | Pass | 8 Dec 2026 | Contract test fix 9, directory. |
| 19 Contract still fits | Pass | 8 Dec 2026 | 21,388 bytes, under 24,576. |
| 20 Remaining Slither findings accepted | Pass with accepted risk | 8 Dec 2026 | Slither 0.11.6, solc 0.8.39 via-IR runs 1: 9 findings, all Informational, same as before. Timestamp, assembly, and calls in a loop, reasons in step 1. |

Freeze the exact commit you audited. Write its hash here before
you deploy anything:

Audited commit: c77165416011c8b1cd1f2bb04bf5bc6d78c70b97

If a check fails, do not deploy. Fix it, retest, rerun this pack
from step 1, and write the new commit hash above.

## Before mainnet

1. Every check above passes, on a fresh Amoy deploy of the fixed
   contracts, not only on a local chain.
2. Ownership is a multisig, tested on Amoy, see check 17.
3. The decision on check 6 is written down.
4. The audited commit is frozen. Nothing changes after the freeze
   without a new audit pass.
5. If a real brand asks for an independent audit, get one. This
   pack is not that, and saying otherwise would be dishonest.

## Honest limits of this pack

1. It cannot check what is not in the code: whether the human
   reviewer really checks papers, whether a lab really tested a
   product, whether a paper certificate is itself fake.
2. It cannot check the off chain world: the producer website, the
   label printer, the shop shelf, or whether the liquid in the
   bottle is what the label says.
3. It cannot prove there is no bug, only that the checks above
   were tried and passed. A bug nobody thought to try for can
   still be there. That is exactly what an independent audit is
   for.
