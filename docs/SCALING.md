# TrueOrigin producer scale, v0.8

## Batches today

A batch is at most 20 units in one on chain transaction, because
the v0.4 contract registers every serial in the call, and gas
grows with the batch. The producer page validates every unit off
chain first, in `TrueOriginIdentity.validateBatch`, and a batch
with any bad unit is not submitted at all. The errors are listed
per unit: bad GTIN check digit, bad prefix, expiry in the past,
duplicate serial, bad serial checksum, duplicate or malformed
concealed code, or a batch over 20 units. Nothing is signed and
nothing goes on chain until the batch is clean.

For a larger run, split it into groups of 20 and register each
group. That works today, with no contract change.

## The future scale path: merkle root batch registration

For thousands of units, registering every serial on chain is
too expensive. The future path is a merkle root batch:

1. The producer builds a merkle tree off chain. Each leaf is the
   hash of one unit: `keccak256(gtin, serial, productHash, batch,
   expiry)`. The tree root is one 32 byte hash for the whole batch.
2. The producer registers only the root on chain, in one cheap
   call, with the batch code and the expiry. One transaction, no
   matter how many units.
3. A shopper proves a unit belongs to the batch with a merkle
   proof: the leaf plus the sibling hashes up to the root. The
   proof is checked on chain or in the browser against the stored
   root. The proof is small, about 10 hashes for a batch of 1,000
   units.
4. The concealed code flow does not change: the code hash is
   still bound to the serial, and the first use check still works.
   Scan counts move to events or to the relayer, because there is
   no per unit storage slot to count in anymore.

## Worldwide scope

TrueOrigin is for the whole world, every country, not only
Nigeria and the UK. Batch registration, validation, and merkle
proofs work the same for a maker in any country. Nigeria CAC and
UK Companies House are examples of country registries, not a
limit. Where a country has no free registry API, the check falls
back to manual human review, never to a pass, and never to a
rejection just because of the country. The same applies to GS1,
domain, trademark, and lab checks, and to language, currency,
and timezone in the scan result.

## Why it is not implemented here

A merkle root batch needs a contract change: a new function to
register a root, storage for roots, and a proof check in
`verifyProduct` or a new view. The contract is owned by another
workstream, and the live contract is v0.4, which registers every
serial. This document records the design only. Do not implement
the contract change in the scan workstream.

## What stays true at any scale

- Every unit is validated off chain before anything is signed.
- A bad batch is never half registered.
- The off chain birth record is still the proof, and its hash is
  still what the chain commits to.
- A full Green still needs the off chain record actually checked.
- Concealed codes are still printed on a separate run, never with
  the public QR.
