# TrueOrigin v0.7 automatic verification checks

v0.4 verification is human review first. A maker submits a business
registration, a GS1 company prefix, and a company domain, a human
checks them, and only the hash of the evidence pack goes on chain.
v0.7 adds an automatic check against the public databases, so the
human only has to look at the cases the machine cannot decide.

There is no single global database. Verification checks three separate
places, plus trademark for disputes.

## The three databases

### 1. GS1, the company prefix and the GTIN

Source: Verified by GS1, the successor to GEPIR.
Free web lookup: https://gepir.gs1.org/
GS1 US free lookup: https://www.gs1us.org/tools/gs1-company-database-gepir

What is free: 30 searches a day per IP in the web search. Anyone can
check a GTIN, a company prefix, or a company name and see the licence
holder.
What needs a key: a public JSON API. There is none without a GS1
member login. GS1 Cloud is a paid API.
What is automatic now: the GTIN check digit, and whether the supplied
GS1 company prefix is the start of the GTIN. Both are pure maths and
run offline.
What is still manual: the licence lookup itself. A human runs the free
web search and confirms the licence holder is the maker. `checkGS1`
returns "manual" when no lookup function is supplied, and a failed
lookup is never a pass.

### 2. Country business registry

United Kingdom: Companies House Public Data API.
Free, needs a free REST API key, no card. The key is sent as HTTP
Basic auth, the key as the username, empty password. 600 requests per
5 minutes per key.
API: https://api.company-information.service.gov.uk/company/{company_number}
Key from: https://developer.company-information.service.gov.uk/
What it returns: company name, status, type, date of creation,
registered office, SIC codes. `checkCompanyRegistry` passes only
when the status is "active" and the registered name matches the
claimed company name. A dissolved company, or a number that belongs
to a different company, is a fail.

Nigeria: CAC public search, plus OpenCorporates.
CAC is free, no account, no public API. It is a web form with a
CAPTCHA, at the current iCRP portal
https://icrp.cac.gov.ng/public-search/
What it returns: registered name, RC or BN number, entity type,
registration date, status. A human runs it and checks the name, the
RC number, and the Active status against the certificate. CAC terms
prohibit automated scraping, so this module never scrapes it.
What is automatic now: OpenCorporates, when a free token is set,
searches its open data for the company in jurisdiction "ng".
Coverage is partial and lags the official register, so a company
not found there is "manual", never a fail, and the CAC public
search is still the final check. Without a token, Nigeria is
"manual" unless a fixture lookup is injected.

United States: SEC EDGAR for public companies, OpenCorporates
for private companies, state register as the final check.
SEC EDGAR is free, no key, at
https://data.sec.gov/submissions/CIK{10-digit CIK}.json
It needs only a descriptive User-Agent header with a contact,
and allows 10 requests a second. A company is found by its
10 digit CIK, or by its stock ticker through the SEC ticker
file at https://www.sec.gov/files/company_tickers.json
What it returns: the filing company name, tickers, entity type,
and filing history. It only covers US public companies. A
private company is not in EDGAR at all, so not being found
there is "manual", never a fail. Private companies are checked
against OpenCorporates when a free token is set, otherwise a
human checks the register for the state of incorporation.
Supply the US state of incorporation, 2 letters, to narrow
the check. California has its own free API, but it needs a
free account and API key, which is not wired yet.

European Union: VIES, when a VAT number is supplied.
Free, no key, no registration, at
https://ec.europa.eu/taxation_customs/vies/rest-api/ms/{country}/vat/{number}
What it returns: whether the VAT number is valid, and the
registered trader name and address, from the national VAT
database. It covers the 27 EU member states plus Northern
Ireland, code XI. The UK left VIES in 2021. It proves VAT
registration, not incorporation, and the check reason says
so plainly. Some member states withhold the name, and some
return MS_UNAVAILABLE when their register is down. Both are
"manual", never a pass. Without a VAT number, OpenCorporates
when a free token is set, otherwise a human checks the
national register.

Brazil: BrasilAPI, free, no key.
https://brasilapi.com.br/api/cnpj/v1/{cnpj}
Lookup by 14 digit CNPJ only, from the Receita Federal monthly
open data. What it returns: the legal name, razao_social, and
the registration status, ATIVA when the company is active.
Data is monthly, not real time, so a company registered in the
last few weeks may not appear yet, and that is "manual", never
a fail. A record that exists but is not ATIVA, or belongs to
a different name, is a fail.

Any country, with an LEI: GLEIF, free, no key.
https://api.gleif.org/api/v1/lei-records/{lei}
About 3.5 million records, 60 requests a minute. What it
returns: the legal name, the legal jurisdiction, and the
ACTIVE status of the entity behind that 20 character LEI, and
the local registration authority and number. Most small
producers have no LEI, so a missing LEI is "manual", never a
fail. A supplied LEI that does not exist is a fail.

Any country, with an OpenCorporates token: OpenCorporates.
Free open data tier, 200 requests a month, needs a free token
from https://opencorporates.com/api_accounts/new, sent as
api_token. Keyless calls return 401. The token lives only as
a server secret, never in the browser or in GitHub. Without
it this path is "manual", never a pass. Coverage is partial
and lags the official register, so a company not found here
is "manual", never a fail. A record found under the exact
number with a different name is a fail.

Every other country without a token or an LEI: "manual" with
the same rule. A human checks the national register and
matches the name and number to the certificate. No free
public API is wired for it in this module.

Country by country, `registryCheckForCountry(country)` in
`verification/checks.mjs` returns the automatic or manual
status, the source, and the note for each country, so the
site can tell the truth about each one.

### 3. Domain control

Proof: a DNS TXT record. TrueOrigin generates a token, the maker
publishes `trueorigin-verify=<token>` as a TXT record at
`_trueorigin-verify.<domain>`, and anyone can read it back from
public DNS. Only someone who can edit the domain DNS can do that.
Free public DNS lookup without a key:
https://dns.google/resolve?name=_trueorigin-verify.<domain>&type=TXT

What is automatic now: the email domain must equal the claimed
domain, and the TXT token must be present in the DNS answers.
What is still manual: the check returns "manual" when no DNS data
was supplied, because a static page cannot query DNS. The relayer
or the review tool queries DNS and passes the records in.
Scammer signal: if the domain label shares no word with the company
name, the check is "manual" with `scammerSignal: true`, even when
the TXT proof is present, because that is how a lookalike domain
looks. A human must confirm it is the real company domain.

### 4. Trademark, for disputes only

Source: WIPO Global Brand Database, free public web search, more
than 63 million records, no registration.
https://branddb.wipo.int/

No public API, so without results this check is "manual" and a
human runs the web search. When results are supplied, an exact mark
registered to this company is a pass, the same mark registered to a
different owner is a fail, because it supports a dispute against
the maker, and no exact match is "manual". A trademark check does
not gate Verified, it gates a dispute, and a trademark fail blocks
Verified.

## Result format

Every check returns `{ check, result, reason, source, details }`,
result is "pass", "fail", or "manual", never a bare boolean.

`runAllChecks` returns:

```
{
  makerAddress, companyName, gs1CompanyPrefix, domain,
  businessNumber, country,
  checks: [ ...one result per check... ],
  recommendation: "Unverified" | "Pending" | "Verified" | "Certified",
  humanReviewRequired: true | false,
  labAttestation: true | false,
  checkedAt: "ISO date"
}
```

Recommendation rules, same levels as the v0.4 contract:

- Certified: GS1, registry, domain, and trademark all pass, and a
  lab attestation is on file.
- Verified: GS1, registry, and domain pass. Trademark may be manual.
- Pending: no check fails, but at least one check is manual.
- Unverified: any check fails. The maker may have mistyped a number,
  or may be a scammer, and only a human can tell which.

`humanReviewRequired` is true when any check is manual or any check
fails. The v0.8-verify relayer rejects a Live batch when an
automatic check fails, and sends anything manual to the human
review queue. The relayer never verifies a maker itself.

## Demo

Run `node verification/demo.mjs`. It runs the checks against the two
demo makers, Sunrise Bee Farm and Atlas Grove Press, using only
public data, plus a fixture maker that shows the passing path.

The two demo makers are fictional sample makers. They have no real
business number, no real domain, and no GS1 licence on file, so
their checks come back "manual" and their recommendation is
"Pending" with human review required. That is the correct outcome:
a fictional maker cannot be auto verified. The fixture maker,
Example Foods Ltd, is also not a real company, and its evidence is
supplied as fixtures, so it shows Verified, and Certified with a lab
attestation, without claiming any real company is verified.

## Lab registry and signed attestations, v0.8-verify

The free text `labResult` in the producer record earns nothing. A
maker can write any lab result. For Certified, a lab must sign an
attestation, and the signature must verify against the lab
registry.

`verification/labs.mjs` holds the registry, which starts empty on
purpose. No lab is trusted by default. A lab is added only after a
human checks its ISO/IEC 17025 accreditation with the issuing
accreditation body. Each entry has a lab id, name, country,
accreditation body, accreditation number, and a public key, which
is an Ethereum address.

The attestation message is exact: "TrueOrigin lab attestation"
with the maker address and the lab id. `verifyLabAttestation`
recovers the signer with `verifyMessage` and checks three things:
the lab id is in the registry, the recovered signer is the lab
public key, and the message is for this maker address. It returns
`{ valid, labId, labName, reason }`. A wrong maker, a wrong key, a
bad signature, or an unknown lab all fail, and a failed attestation
never counts toward Certified.

`runAllChecks` accepts a lab attestation as a boolean, for the v0.7
fixture behaviour, or as a verified object from `labs.mjs`. Only
`labAttestation === true` or `labAttestation.verified === true`
counts. An unverified lab object does not count toward Certified.
The relayer verifies attestations server side with
`POST /verify-lab-attestation`, and the operator adds labs with
`POST /register-lab`, operator key only.

## Free TrueOrigin ID, for small producers without GS1, v0.8-verify

Verified requires a GS1 company prefix in the v0.4 contract, and a
GS1 licence costs money. That contradicts "free" for a small
producer, and the proposal promised a free fallback identifier. The
fallback is now built, in `verification/checks.mjs`, and tested.

- `generateFallbackGtin({ companyName, businessNumber, country })`
  returns a deterministic 14 digit GTIN starting 02, in the GS1
  restricted circulation range, which GS1 reserves for internal use
  and never allocates as a company prefix. The remaining digits are
  derived from the maker identity with a pure JavaScript hash, and
  the last digit is a real GS1 check digit, so it passes
  `validateGtin` in the contract. The same maker always gets the
  same fallback GTIN, and two different makers get different ones.
- `checkFallback` passes only when the supplied GTIN is exactly
  the fallback GTIN derived from the company name, business
  number, and country. Missing identity fields are manual, never a
  pass. A wrong check digit or a GTIN that does not match is a
  fail.
- `runFallbackChecks` is the same checks as `runAllChecks`, with
  the GS1 check replaced by the fallback check. It returns
  `verificationPath: "trueorigin-free-id"` and `fallbackGtin`, and
  the same recommendation rules. The scan says "Verified via
  TrueOrigin free ID, not GS1", so nobody is misled into thinking
  it is a GS1 licence. Verified through the fallback is real
  verification, of the business registration and the domain, not a
  pretend GS1 licence.

The producer page has a checkbox, "I do not have a GS1 licence,
use the free TrueOrigin ID instead". Ticking it generates the
fallback GTIN, fills the product form with it, and runs the
fallback checks. The relayer uses the fallback path automatically
when a producer has no GS1 prefix on file.

## Files

- `verification/checks.mjs`: the checks. No network on its own, no
  keys, no paid service, Node builtins only. Live lookups take an
  injected fetch function. Also holds the free TrueOrigin ID
  fallback, `generateFallbackGtin`, `checkFallback`, and
  `runFallbackChecks`.
- `verification/labs.mjs`: the lab key registry, empty by default,
  with `registerLab`, `getLab`, `listLabs`, and
  `verifyLabAttestation`. Node only, it imports ethers. The
  browser never imports it; the relayer verifies attestations
  server side, and the owner verifies one before `certifyMaker`.
- `verification/demo.mjs`: the demo run above.
- `test/verification.mjs`: 21 tests, fixtures only.
