# TrueOrigin audit quotes, prepared 8 December 2026

Nothing here has been sent. Nothing has been paid. These are drafts only.
Abass must read the exact text and the destination, and say yes, before
anything goes to any firm. No audit price below is a quote for TrueOrigin.
Every firm quotes per scope after it reads the code.

## What is being audited

TrueOrigin is a free, open source product authenticity checker. Every unit
of a product gets a unique serial, a public QR, and a concealed single use
code. Only verified makers can register a batch. Shoppers scan free, with
no app, no account, and no wallet.

Code: https://github.com/alo-elihs/TrueOrigin
Live site: https://alo-elihs.github.io/TrueOrigin/
Chain: Polygon Amoy testnet, chain id 80002, for now. Mainnet is the end
goal, after an audit.
Contracts, Solidity ^0.8.20, no external dependencies:
ProductRegistry 0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7, 1,358 lines,
about 21,678 bytes deployed.
ProductRegistryViews 0x18e018F13884f6eaaE01ac2b44ac3e2affffEfF1, 545 lines,
about 9,731 bytes deployed.
TrueOriginDirectory 0x18AAC3dD7f1b4703042AEE002660dFE989ccfA34, 68 lines,
about 1,628 bytes deployed.
Total about 1,971 lines, about 1,332 lines of code without blanks and
comments. The registry holds makers, verification levels, prefixes,
products, batches, scans, and concealed code use. It holds no user funds,
no token, and no money. The main risks are a fake maker getting verified,
a prefix being stolen, a serial being forged, a concealed code being
reused, and the owner key being a single key.

## Audit options, researched 8 December 2026

Sources are named with each row. Prices are market ranges from those
sources, not quotes for TrueOrigin. Where a firm publishes no price, that
is stated plainly.

| Firm and model | Price, if published | Time | How to request a quote | Fits this size |
| --- | --- | --- | --- | --- |
| Hacken, private firm audit, senior led manual review plus automated checks, public report, remediation check | Publishes $5,000 to $100,000 plus, and $10,000 to $30,000 for small and mid size projects. Source: Hacken smart contract audit page, hacken.io, read 8 Dec 2026. Also $3,000 to $100,000 plus in a comparison dated Nov 2026. | Quote in 1 to 2 days, audit 5 to 15 business days for a simple scope, 10 to 20 business days in their bridge page. Source: Hacken pages, read 8 Dec 2026. | Quote form on the Hacken smart contract audit page, or email support@hacken.io. Page: https://hacken.io/services/blockchain-security/smart-contract-security-audit/ | Yes, this is the lowest published range for a named firm, and Hacken says it takes small projects. |
| Trail of Bits, top tier private firm audit, manual review, Slither, Echidna, Medusa, public reports | No published price. A public proposal to the Arbitrum DAO put it at $25,000 per engineer per week. Third party guides put a simple scope at $42,000 to $180,000. Source: Firepan Trail of Bits cost page, Oct 2026, and Onyx marketplace listing, read 8 Dec 2026. | Quote by request, no published lead time. A two engineer three week review at that rate would be about $150,000. | Contact form on trailofbits.com, or email info@trailofbits.com. Page: https://www.trailofbits.com/contact | Yes in skill, no in price for a free project with no funds held. This is the credibility pick, not the low cost pick. |
| OpenZeppelin, top tier private firm audit, line by line review | No published price. Third party guides put it at $50,000 to $200,000 plus, 4 to 8 weeks. Source: Spark money firm comparison and Coinweb OpenZeppelin review, Nov 2026, read 8 Dec 2026. | Quote by request, 4 to 8 weeks for the audit itself. | Request form: https://www.openzeppelin.com/request | Yes in skill, no in price for this project. Same as Trail of Bits, credibility pick. |
| CertiK, private firm audit, plus Skynet monitoring | No published price, quote only. Third party guides put entry level at about $10,000, large protocols much more. Source: smartcontractauditor.ai cost guide, updated 6 Dec 2026. | Quote by request, 3 to 5 weeks in one guide. | CertiK website quote form. | Maybe, entry level is low, but the range above it is wide and the public score is mixed. |
| Quantstamp, private firm audit | No published price. Third party guides put it at $15,000 to $75,000, and one guide says audits start at about $5,000. Source: smartcontractauditor.ai, 6 Dec 2026, and Gitnux industry statistics, Dec 2026. | Quote by request. | Quantstamp website quote form. | Maybe, worth a quote in the same round as Hacken. |
| Cyfrin CodeHawks, audit contest, many independent researchers compete for a prize pool, judged findings | You fund the prize pool. Public contests seen in 2026: $4,000 for a small invite only scope, $15,000 for a 394 line scope, $40,000 for a 186 line scope, $60,000 for a 2,301 line scope, $80,000 for a 4,307 line scope. A common rule is $15 to $35 per line of code in scope, with a $30,000 to $50,000 minimum for a meaningful scope. Source: CodeHawks public contest pages, via bugbounty.fyi, and FourthWeb pricing guide, 26 Nov 2026. For TrueOrigin at about 1,332 lines of code, that rule gives about $20,000 to $46,000, but the pool is set by the project, and a smaller pool gets fewer researchers. | Contest 1 to 2 weeks, judging about 3 weeks. Source: guardian.security comparison, Nov 2026. | Host a competition through the CodeHawks website, codehawks.cyfrin.io. | Yes, and this is the lowest real cost path to many eyes, if the pool is funded. It is not a private report with a named firm behind it. |
| Sherlock, audit contest or private collaborative audit, Lead Senior Watson plus researchers | No published price for its own audits. Its market reference, Feb 2026, puts the market at $5,000 to $20,000 for a simple token, $40,000 to $100,000 for a mid complexity protocol, $150,000 plus for enterprise work. Contest time by size: about 3 days at 500 lines, about 6 days at 1,000 lines, about 18 days at 3,000 lines. Source: Sherlock market reference via idealogic.io, and zealynx.io, Nov 2026. | Quote by request, contest time as above. | Sherlock website contact form. | Yes, similar to CodeHawks. Ask for a contest quote in the same round. |
| Code4rena, audit contest | Public pools seen Sep 2026: $18,000 to $183,500, plus a 10 percent platform fee. Source: idealogic.io, Sep 2026 snapshot. | Contest 1 to 2 weeks. | Code4rena website. | Not recommended as first pick: a Nov 2026 review says Code4rena is winding down. Check it is still live before sending anything there. |
| Slither, free automated first pass, by Trail of Bits, open source | $0. Free to run, no account, no card. | Minutes. | Run locally, see the findings below. | Yes, done below. It is a first pass only, it is not an audit, and no firm signs for what it missed. |

## Free automated first pass, Slither 0.11.6, run 8 December 2026

Tool: Slither 0.11.6, installed in a temporary Python virtual environment
on this machine, with solc 0.8.20, via IR and optimizer, the same way the
contracts compile. Command, per contract:
slither contracts/ProductRegistry.sol, with solc 0.8.20, via IR, optimize.
Same for ProductRegistryViews.sol and TrueOriginDirectory.sol.
Slither returns a non zero exit code when it finds anything, so the exit
code alone is not a failure. All 15 findings are Informational, the lowest
severity Slither reports. There are no High, Medium, or Low findings.

### ProductRegistry.sol, 8 findings

1. encodePacked collision, ProductRegistry.sol lines 410 to 416,
productKey, keccak256 of abi.encodePacked of GTIN plus serial.
Real in theory, low risk in practice. GTIN is 14 digits and the serial
is 24 characters, so the two parts have fixed lengths in real use, and
a collision needs a GTIN and serial pair that also passes the GTIN
check digit and the serial checksum. An auditor will still flag it,
and the fix is abi.encode with fixed length fields, or a separator
that cannot appear in either part. Not fixed in this task, because the
task was research and drafts only.
2. encodePacked collision, lines 432 to 451, birthMessageHash, same
pattern, GTIN, serial, product hash, batch, expiry, contract address,
chain id. Same judgement as finding 1. The contract address and chain
id at the end make a replay across contracts unlikely, but the
collision shape is the same.
3. encodePacked collision, lines 1049 to 1057, merkleLeaf, same
pattern. Same judgement as finding 1.
4. Block timestamp, lines 983 to 1044, _register, expiry must be after
block.timestamp. Not a vulnerability in practice. Miners can move the
timestamp by seconds, expiry dates here are months and years away, so
a few seconds cannot change a verdict. Keep it, and tell the auditor
it is intentional.
5. Block timestamp, lines 1083 to 1103, registerMerkleRoot, same expiry
check. Same judgement as finding 4.
6. Assembly, lines 486 to 516, validateSerialChecksum, inline assembly.
Informational only. The assembly reads characters to check the
checksum, it does not move funds or change state.
7. Assembly, lines 1332 to 1357, _recoverSigner, inline assembly to
read r, s, v from a signature. Informational only. The function then
checks v is 27 or 28, checks s is at most half the curve order, so a
malleated signature is rejected, checks the signer is not zero, and
uses ecrecover on the Ethereum signed message hash. That low s check
is the fix for signature malleability, and it is already in the code.
8. Solidity version, line 2, pragma ^0.8.20. Slither says this version
range contains known severe issues: VerbatimInvalidDeduplication,
FullInlinerNonExpressionSplitArgumentEvaluationOrder,
MissingSideEffectsOnSelectorAccess. Those are compiler bugs that
affect specific code patterns, and Slither flags the version range,
not a bug in this code. The fix an auditor will likely ask for is to
pin the pragma to a newer patched version, for example 0.8.24 or
later, and recompile and retest. Not changed in this task, because
changing the compiler version changes the deployed bytecode and
needs a full retest and redeploy.

### ProductRegistryViews.sol, 6 findings

1. Calls in a loop, lines 324 to 331, getMakers, external call to
registry.makerList inside a loop. Informational only. This is a view
function, it moves no funds, it cannot be reentered for profit, and
the loop is bounded by the number of makers. A large maker list
could make the call expensive to read, which is a gas and pagination
note, not a security bug.
2. Calls in a loop, lines 334 to 341, getMakerProducts, same shape.
Same judgement as finding 1.
3. Calls in a loop, lines 213 to 227, _readEvent, called from
getEvents, same shape. Same judgement as finding 1.
4. Calls in a loop, lines 441 to 453, getBatchKeys, same shape. Same
judgement as finding 1.
5. Assembly, lines 519 to 544, _recoverSigner, same as the registry
finding 7. The same low s check applies here.
6. Solidity version, line 2, same as the registry finding 8.

### TrueOriginDirectory.sol, 1 finding

1. Solidity version, line 2, same as the registry finding 8. No other
finding. The directory only records the current and previous contract
addresses, and only the owner can change them.

### What the automated pass did not check

Slither does not check the business logic: whether a fake maker can
get verified, whether a prefix dispute is fair, whether a concealed
code can be reused, whether the relayer can be tricked, whether the
owner key being a single key is acceptable, or whether the off chain
record matches the on chain hash. Those are exactly what a human
audit must check, and they are the reason the automated pass is not
enough on its own.

## Draft quote requests, do not send without Abass saying yes

Each draft is in plain direct words. Each one asks the same question:
what is your price and timeline for an audit. Each one names the same
scope, so the three quotes can be compared. The scope is the three
contracts at the commit on main at the time of sending, plus the
deployed addresses on Amoy. Freeze that commit before sending, and
put the commit hash in the message at send time.

### Draft 1, Hacken, lowest published range

To: Hacken quote form on
https://hacken.io/services/blockchain-security/smart-contract-security-audit/
or email support@hacken.io
Subject: Audit quote request, TrueOrigin product authenticity contracts

Hello, my name is Ajagbe Abass Olashile, founder of TrueOrigin. I built
an open source product authenticity checker, and I need a smart contract
audit before I deploy to mainnet.

The code is public at https://github.com/alo-elihs/TrueOrigin
The live site is https://alo-elihs.github.io/TrueOrigin/
The contracts are Solidity ^0.8.20, no external dependencies, about
1,332 lines of code in three contracts. ProductRegistry is 1,358 lines,
ProductRegistryViews is 545 lines, TrueOriginDirectory is 68 lines.
They are live on Polygon Amoy testnet, chain id 80002, at
ProductRegistry 0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7,
Views 0x18e018F13884f6eaaE01ac2b44ac3e2affffEfF1,
Directory 0x18AAC3dD7f1b4703042AEE002660dFE989ccfA34.

What the contracts do, in one paragraph. Every unit of a product gets
a unique serial and a public QR. Only a verified maker can register a
batch. A maker is verified after human review of business registration,
GS1 prefix, and domain proof, with levels Unverified, Pending, Verified,
and Certified. A shopper scans free, with no app, no account, and no
wallet, and sees Green for a real first use, Amber for careful, and Red
for fake, used, expired, or deactivated. The contracts hold no user
funds, no token, and no money. The main risks I want you to check are a
fake maker getting verified, a company prefix being stolen, a serial
being forged, a concealed single use code being reused, and the owner
key being a single key.

Please tell me your price and timeline for an audit of these three
contracts, what the report includes, whether a remediation check is
included, and what you need from me to start. Thank you. Ajagbe Abass
Olashile, haybgold@gmail.com, founder of TrueOrigin.

### Draft 2, Trail of Bits, top tier

To: Trail of Bits contact form on https://www.trailofbits.com/contact
or email info@trailofbits.com
Subject: Audit quote request, TrueOrigin product authenticity contracts

Hello, my name is Ajagbe Abass Olashile, founder of TrueOrigin. I built
an open source product authenticity checker, and I need a smart contract
audit before I deploy to mainnet.

The code is public at https://github.com/alo-elihs/TrueOrigin
The live site is https://alo-elihs.github.io/TrueOrigin/
The contracts are Solidity ^0.8.20, no external dependencies, about
1,332 lines of code in three contracts. ProductRegistry is 1,358 lines,
ProductRegistryViews is 545 lines, TrueOriginDirectory is 68 lines.
They are live on Polygon Amoy testnet, chain id 80002, at
ProductRegistry 0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7,
Views 0x18e018F13884f6eaaE01ac2b44ac3e2affffEfF1,
Directory 0x18AAC3dD7f1b4703042AEE002660dFE989ccfA34.

What the contracts do, in one paragraph. Every unit of a product gets
a unique serial and a public QR. Only a verified maker can register a
batch. A maker is verified after human review of business registration,
GS1 prefix, and domain proof, with levels Unverified, Pending, Verified,
and Certified. A shopper scans free, with no app, no account, and no
wallet, and sees Green for a real first use, Amber for careful, and Red
for fake, used, expired, or deactivated. The contracts hold no user
funds, no token, and no money. The main risks I want you to check are a
fake maker getting verified, a company prefix being stolen, a serial
being forged, a concealed single use code being reused, and the owner
key being a single key.

Please tell me your price and timeline for an audit of these three
contracts, what the report includes, whether a remediation check is
included, and what you need from me to start. Thank you. Ajagbe Abass
Olashile, haybgold@gmail.com, founder of TrueOrigin.

### Draft 3, Cyfrin CodeHawks, audit contest

To: CodeHawks website, codehawks.cyfrin.io, host a competition
Subject: Audit contest quote request, TrueOrigin product authenticity contracts

Hello, my name is Ajagbe Abass Olashile, founder of TrueOrigin. I built
an open source product authenticity checker, and I need an audit contest
before I deploy to mainnet.

The code is public at https://github.com/alo-elihs/TrueOrigin
The live site is https://alo-elihs.github.io/TrueOrigin/
The contracts are Solidity ^0.8.20, no external dependencies, about
1,332 lines of code in three contracts. ProductRegistry is 1,358 lines,
ProductRegistryViews is 545 lines, TrueOriginDirectory is 68 lines.
They are live on Polygon Amoy testnet, chain id 80002, at
ProductRegistry 0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7,
Views 0x18e018F13884f6eaaE01ac2b44ac3e2affffEfF1,
Directory 0x18AAC3dD7f1b4703042AEE002660dFE989ccfA34.

What the contracts do, in one paragraph. Every unit of a product gets
a unique serial and a public QR. Only a verified maker can register a
batch. A maker is verified after human review of business registration,
GS1 prefix, and domain proof, with levels Unverified, Pending, Verified,
and Certified. A shopper scans free, with no app, no account, and no
wallet, and sees Green for a real first use, Amber for careful, and Red
for fake, used, expired, or deactivated. The contracts hold no user
funds, no token, and no money. The main risks I want you to check are a
fake maker getting verified, a company prefix being stolen, a serial
being forged, a concealed single use code being reused, and the owner
key being a single key.

Please tell me what prize pool you recommend for this scope, what your
platform fee is, how long the contest and judging take, and what you
need from me to start. Thank you. Ajagbe Abass Olashile,
haybgold@gmail.com, founder of TrueOrigin.

## Recommended lowest cost path to a real audit

1. Send draft 1 to Hacken first, and draft 3 to CodeHawks in the same
week, so the two quotes arrive together and can be compared. Hacken is
the cheapest named firm with a published range. CodeHawks is the
cheapest path to many eyes, if a pool is funded.
2. Send draft 2 to Trail of Bits as well, only to learn the top tier
price, and only pay it if Abass decides the name is worth it. Do not
pay a top tier price by default for a contract that holds no funds.
3. Before any firm starts, fix the two Slither items an auditor will
ask for anyway: pin the Solidity pragma to a newer patched version and
retest and redeploy on Amoy, and change the three encodePacked hashes
to a form that cannot collide, then rerun Slither and the full test
suite. That work costs $0, and it stops the audit billing time for
cleanup.
4. Freeze one commit, send that commit hash to the firm, and do not
change the contracts while the audit runs, or the report will not
match the code.
5. Do not deploy to mainnet until the audit report is in, the findings
are fixed, and the fixes are rechecked. The mainnet gas to deploy is
about $0.12, the audit is the cost that matters, and no audit price
here is a quote until a firm replies in writing.
