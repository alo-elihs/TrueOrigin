# TrueOrigin review queue: who reviews, how long, how to appeal

TrueOrigin is open source and worldwide, but a Green verdict means a
human checked that the maker is who they say they are. The blockchain
proves a record was not changed. Verification proves who made the
product in the first place. This page explains the review process in
plain language, for makers, shoppers, and reviewers.

## Who reviews

Today, the reviewer is the TrueOrigin operator, the person who runs
the project, currently Abass, the founder. There is no review team
yet. The operator reviews every Pending maker, every disputed prefix
claim, and every fraud report. The operator is also the contract
owner on chain, which is the single key holder risk named in the
v0.8 audit. Before any mainnet step, a second key holder must be
added, and verification decisions must be signed by two people, not
one. Until then, every decision is recorded in the review queue with
the reviewer name, the date, and the reason, so it can be checked
later.

## What a reviewer checks

A maker submits an evidence pack. The evidence pack hash is on
chain, and the pack itself is held by the maker and the reviewer.
The reviewer checks, in order:

1. GS1. The GS1 company prefix against the GS1 Registry Platform,
   the public lookup GS1 runs, plus the GS1 certificate. Or, for
   the free TrueOrigin ID path, the fallback GTIN in the 02
   restricted circulation range, which is not a GS1 licence and is
   shown as such on every scan.
2. Business registration. The registration number against the
   business registry of the maker country: Nigeria CAC, UK
   Companies House, a US state registry, or the national register
   of any other country. There is no single world register, so a
   country with no free lookup is checked by hand, never passed
   automatically.
3. Domain. The company email comes from the company domain, and
   the maker proves control of the domain with the DNS TXT record
   `trueorigin-verify=<token>` at `_trueorigin-verify.<domain>`.
4. Trademark, for disputes only. The mark in the WIPO Global Brand
   Database and the national trademark office, plus GS1 proof again.
5. Lab, for Certified only. The lab attestation signature is
   verified against the lab registry in `verification/labs.mjs`
   before Certified is recommended. A lab result written as free
   text earns nothing.

The automatic checks in `verification/checks.mjs` do the parts a
computer can do: GTIN check digit, GS1 prefix against GTIN, the UK
Companies House free API when a key is set, the DNS TXT record, and
WIPO result parsing when results are supplied. A check that cannot
run is manual, never a pass. A failed check falls back to
Unverified with human review, never to a pass.

## How long it takes

The target is 3 working days from a complete evidence pack to a
decision. A complete pack means legal name, business registration
number, country, GS1 company prefix or the free TrueOrigin ID
choice, domain, company email from that domain, both certificate
files hashed, and the domain TXT record published. An incomplete
pack is returned with a note saying what is missing, and the clock
restarts when the maker resubmits. There is no fee for a review.

Disputes take longer, because both sides get a say. The target is
14 working days from a complete dispute filing to a decision. A
dispute filing needs trademark proof and GS1 proof, with the proof
hashes on chain. While a dispute is open, the disputed prefix stays
with the current owner, and new batches under that prefix are
paused.

## The review queue

The queue lives in the relayer store, and is read and decided
through the relayer, operator only:

- `POST /review-queue`, body `{ "operatorKey": "..." }`, lists
  every entry, open first, with the maker address, email, evidence
  hash, automatic checks, and recommendation.
- `POST /review-decision`, body
  `{ "operatorKey": "...", "id": "RQ-...", "decision": "approve" | "reject" | "reinstate", "note": "..." }`,
  records the decision, the date, and the note.

Entries are created automatically:

- A maker submits verification evidence, type
  `verification-manual` when a check is manual, or
  `verification-failed` when a check fails.
- A Live batch runs the automatic checks again, and a failed check
  rejects the batch and opens a `verification-failed` entry.
- A manual check on a Live batch allows the batch, because a human
  already verified the maker, but opens a `verification-manual`
  entry for a human to look at.
- A deactivated maker tries to register, and a
  `maker-deactivated` entry opens, so the appeal is not lost.

The public review page is `review.html`. It reads the queue from
the relayer with the operator key, which the operator types in the
browser and which is never saved. Each entry shows the maker, the
evidence hash, the checks with their source, and the recommendation,
with Approve, Reject, and Reinstate buttons.

## Approve, reject, reinstate

Decisions are recorded in the queue first, then the owner makes the
on chain call. The relayer never verifies a maker itself.

- Approve. The owner calls `verifyMaker` for the maker address,
  after re-checking the evidence. The contract requires the maker
  to be Pending with a non-zero evidence hash, so a maker with no
  evidence on chain cannot be approved by mistake. The maker
  becomes Verified, level 2, and its products can show Green.
- Reject. The owner calls `unverifyMaker`, or `deactivateMaker`
  with a reason for a proven fraud finding. The maker stays
  Unverified, level 0, and its products stay Amber, never Green.
  The note in the queue says why.
- Reinstate. A deactivated maker can come back. The owner calls
  `reactivateMaker` for the maker address, with a reason. The
  contract restores the maker to Pending, level 1, with no
  verification, so its products stay Amber until `verifyMaker`
  runs again. A prefix taken away by an upheld dispute is not
  restored: the maker must claim a prefix again, with fresh proof.

There is no way to reinstate a maker on chain without the owner.
That is a governance limit, and it is why the operator key and the
owner key must be held by different people before mainnet.

## How to appeal

A maker who is rejected or deactivated can appeal by emailing the
operator with the maker address, the decision date, and new
evidence. The appeal is a new review queue entry, type
`verification-manual`, with the note `appeal`. The target is 7
working days for an appeal decision. If the appeal succeeds, the
owner reinstates with `reactivateMaker` and then verifies with
`verifyMaker`, as above. If the appeal fails, the note in the queue
says why, and the maker may appeal once more with new evidence
only, not the same evidence again.

A shopper who finds a fake product reports it from the scan page,
Report a fake. The report goes to the operator, and a confirmed
fake opens a `maker-deactivated` review entry, with the serial and
the reason attached.

## What the queue does not do

- It does not verify a maker automatically. A pass from the
  automatic checks is a recommendation, not a decision. A human
  always makes the decision.
- It does not move money, sign anything, or call the contract.
  On chain calls are owner only, from the owner wallet.
- It does not publish evidence files. Only the evidence pack hash
  is on chain. Certificate files stay with the maker and the
  reviewer, never on chain, never in the repo.

## Status today

- The review queue is built in code: `relayer/handler.mjs`
  endpoints, `review.html`, and this document.
- It is not live yet, because the relayer is not deployed and
  `RELAYER_URL` is empty in the pages. Until it deploys, reviews
  happen by hand: the maker emails the evidence pack, the operator
  checks it against the list above, and calls `verifyMaker` from
  the owner wallet.
- The lab registry starts empty on purpose. No lab is trusted by
  default. A lab is added only after a human checks its ISO/IEC
  17025 accreditation with the issuing body.
- The free TrueOrigin ID path is built and tested. A small producer
  without GS1 can reach Verified through it, and the scan says
  "Verified via TrueOrigin free ID, not GS1", so nobody is misled.
