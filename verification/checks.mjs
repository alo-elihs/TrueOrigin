// TrueOrigin v0.7 automatic verification checks.
//
// Problem: v0.4 verification is human review first. A maker submits a
// business registration, a GS1 company prefix, and a company domain, a
// human checks them, and only the hash of the evidence pack goes on
// chain. There is no single global database to check against, so this
// module checks three separate places: GS1, the country business
// registry, and domain control. A fourth check, trademark, is used for
// disputes, when a real company says a squatter took its prefix.
//
// Rules for this module:
// - No network call happens on its own. Live lookups take an injected
//   fetch function, so tests use fixtures and nothing here calls an API
//   that needs a key by itself.
// - Every check returns { check, result, reason, source, details },
//   where result is "pass", "fail", or "manual". Never a bare boolean.
//   "manual" means the automatic check could not run or could not
//   decide, and a human must check it. A check that cannot run must
//   never report "pass".
// - A failed check means the evidence contradicts the claim, for
//   example the company number is dissolved, or the email domain is
//   not the claimed domain. That is a fail, not a manual.
// - No keys, no paid service, no new dependency. Node builtins only.
//
// Sources, all free, checked 2026-12-08 from public docs:
// - GS1: Verified by GS1, the successor to GEPIR. Free web lookup,
//   30 searches a day per IP, no public JSON API without a GS1 member
//   login. https://gepir.gs1.org/ and the GS1 US free lookup
//   https://www.gs1us.org/tools/gs1-company-database-gepir
// - UK Companies House: Public Data API, free, needs a free REST API
//   key, sent as HTTP Basic auth with the key as the username and an
//   empty password. 600 requests per 5 minutes per key.
//   https://api.company-information.service.gov.uk/company/{number}
//   Key from https://developer.company-information.service.gov.uk/
// - Nigeria CAC: public search, free, no account, no public API, a
//   web form with a CAPTCHA, so a human runs it.
//   https://search.cac.gov.ng/home
// - United States: no single API. Each state Secretary of State
//   keeps its own register, so a human checks the state site.
// - WIPO Global Brand Database: free public web search, more than
//   63 million records, no registration, no public API.
//   https://branddb.wipo.int/
// - Domain control: DNS TXT record. The service generates a token,
//   the maker publishes trueorigin-verify=<token> as a TXT record,
//   and anyone can read it back from public DNS. Free public DNS
//   lookup without a key: https://dns.google/resolve?name=...&type=TXT

export const SOURCES = {
  gs1: "https://gepir.gs1.org/",
  gs1Us: "https://www.gs1us.org/tools/gs1-company-database-gepir",
  companiesHouseApi: "https://api.company-information.service.gov.uk/company/{company_number}",
  companiesHouseHub: "https://developer.company-information.service.gov.uk/",
  cacSearch: "https://search.cac.gov.ng/home",
  wipoBrandDb: "https://branddb.wipo.int/",
  dnsGoogle: "https://dns.google/resolve",
};

// Verification levels, same as the v0.4 contract. This module only
// recommends a level, it never writes one on chain.
export const LEVELS = ["Unverified", "Pending", "Verified", "Certified"];

export function checkResult(check, result, reason, source, details = {}) {
  return { check, result, reason, source, details };
}

// ---------------------------------------------------------------- GS1

// GS1 mod-10 check digit for the first 13 digits of a GTIN-14.
// TrueOrigin GTINs are 14 digits, the same rule the contract uses.
export function gtinCheckDigit(first13) {
  let total = 0;
  for (let i = 0; i < 13; i++) {
    const d = first13.charCodeAt(i) - 48;
    total += i % 2 === 0 ? d * 3 : d;
  }
  return String((10 - (total % 10)) % 10);
}

export function validateGtin(gtin) {
  if (typeof gtin !== "string" || !/^[0-9]{14}$/.test(gtin)) return false;
  return gtinCheckDigit(gtin.slice(0, 13)) === gtin.slice(13);
}

// A GS1 company prefix is numeric and, in a GTIN-14, sits straight
// after the first digit, the packaging indicator. So the GTIN must
// start with indicator + prefix. The prefix length varies by licence,
// which is why the maker must supply it and the registry must confirm it.
export function gs1PrefixMatchesGtin(gtin, gs1CompanyPrefix) {
  if (typeof gs1CompanyPrefix !== "string") return false;
  if (!/^[0-9]{4,12}$/.test(gs1CompanyPrefix)) return false;
  if (!/^[0-9]{14}$/.test(gtin)) return false;
  return gtin.slice(1).startsWith(gs1CompanyPrefix);
}

export function gs1LookupUrl(gtin) {
  return `${SOURCES.gs1}?gtin=${encodeURIComponent(gtin)}`;
}

// lookup, when supplied, is an async function ({ gtin }) => a record
// like { found: true, companyName, gs1CompanyPrefix } or
// { found: false }. Without it the licence lookup is manual: Verified
// by GS1 is a free web search with no public JSON API.
export async function checkGS1({ gtin, gs1CompanyPrefix, companyName, lookup } = {}) {
  const details = { gtin: gtin || null, gs1CompanyPrefix: gs1CompanyPrefix || null };
  if (!validateGtin(gtin)) {
    return checkResult("gs1", "fail",
      "GTIN fails the GS1 check digit, so it is not a real GS1 number.",
      SOURCES.gs1, details);
  }
  details.checkDigit = "pass";
  if (!gs1CompanyPrefix) {
    return checkResult("gs1", "manual",
      "GTIN check digit passes, but no GS1 company prefix was supplied, so a human must confirm the prefix on the GS1 certificate and in Verified by GS1.",
      gs1LookupUrl(gtin), details);
  }
  if (!gs1PrefixMatchesGtin(gtin, gs1CompanyPrefix)) {
    return checkResult("gs1", "fail",
      "The supplied GS1 company prefix is not the start of this GTIN, so the prefix does not belong to this product.",
      gs1LookupUrl(gtin), { ...details, prefixMatchesGtin: false });
  }
  details.prefixMatchesGtin = true;
  if (typeof lookup !== "function") {
    return checkResult("gs1", "manual",
      "GTIN check digit passes and the prefix matches the GTIN, but the licence lookup is manual: Verified by GS1 has no public API, a human runs the free web search, 30 searches a day.",
      gs1LookupUrl(gtin), details);
  }
  let record;
  try {
    record = await lookup({ gtin, gs1CompanyPrefix });
  } catch (err) {
    return checkResult("gs1", "manual",
      `GS1 licence lookup failed (${err.message}), so a human must run the free web search instead. A failed lookup is never a pass.`,
      gs1LookupUrl(gtin), details);
  }
  if (!record || record.found !== true) {
    return checkResult("gs1", "fail",
      "The GS1 licence lookup found no licence for this GTIN and prefix, so the prefix is not registered to anyone.",
      gs1LookupUrl(gtin), { ...details, licenceFound: false });
  }
  details.licenceFound = true;
  details.licenceCompanyName = record.companyName || null;
  if (companyName && record.companyName &&
      normalizeCompanyName(record.companyName) !== normalizeCompanyName(companyName)) {
    return checkResult("gs1", "fail",
      `The GS1 licence for this prefix belongs to "${record.companyName}", not to "${companyName}".`,
      gs1LookupUrl(gtin), details);
  }
  return checkResult("gs1", "pass",
    "GTIN check digit passes, the prefix matches the GTIN, and the GS1 licence lookup names this company.",
    gs1LookupUrl(gtin), details);
}

// ------------------------------------------------------- company registry

export function normalizeCompanyName(name) {
  return String(name || "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\b(LIMITED|LTD|PLC|INC|LLC|CORP|COMPANY|CO|GMBH|SARL|SA|BV|PTY)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function companyNameTokens(name) {
  return normalizeCompanyName(name).split(" ").filter(Boolean);
}

// Two names match when one normalised name contains the other, or when
// they share a distinctive token. Generic words like FARM or PRESS do
// not count on their own, so a scammer trading as "Sunrise Deals" does
// not match "Sunrise Bee Farm" on the word SUNRISE alone. Both the
// claimed name and the register name must share at least two tokens,
// or one must contain the other.
const GENERIC_TOKENS = new Set(["FARM", "PRESS", "FOODS", "FOOD", "GROVE", "BEE", "HONEY", "OLIVE", "OIL", "TRADING", "ENTERPRISES", "VENTURES", "GROUP", "HOLDINGS", "SERVICES", "INDUSTRIES"]);

export function companyNamesMatch(claimed, registered) {
  const a = companyNameTokens(claimed);
  const b = companyNameTokens(registered);
  if (a.length === 0 || b.length === 0) return false;
  const joinedA = ` ${a.join(" ")} `;
  const joinedB = ` ${b.join(" ")} `;
  if (joinedA.includes(joinedB) || joinedB.includes(joinedA)) return true;
  const shared = a.filter((t) => b.includes(t));
  const distinctive = shared.filter((t) => !GENERIC_TOKENS.has(t));
  return distinctive.length >= 1 && shared.length >= 2;
}

// Parse one Companies House profile, GET /company/{number}. Returns a
// check result. Pass needs status "active" and a name that matches the
// claimed company name. A dissolved company, or a different company
// behind the same number, is a fail.
export function parseCompaniesHouseProfile(profile, companyName) {
  const source = SOURCES.companiesHouseApi;
  const details = {
    companyNumber: profile?.company_number || null,
    registeredName: profile?.company_name || null,
    status: profile?.company_status || null,
    type: profile?.type || null,
    dateOfCreation: profile?.date_of_creation || null,
  };
  if (!profile || !profile.company_number) {
    return checkResult("registry", "fail",
      "Companies House has no company under this number.",
      source, details);
  }
  if (profile.company_status !== "active") {
    return checkResult("registry", "fail",
      `Companies House lists this company as "${profile.company_status}", not active, so it cannot be verified as a trading producer.`,
      source, details);
  }
  if (companyName && !companyNamesMatch(companyName, profile.company_name)) {
    return checkResult("registry", "fail",
      `Companies House number belongs to "${profile.company_name}", not to "${companyName}".`,
      source, details);
  }
  return checkResult("registry", "pass",
    `Companies House lists "${profile.company_name}" as active under this number.`,
    source, details);
}

// Registry check by country. fetch, when supplied, is used for the
// Companies House API only. Every other country is manual here, with
// the exact source a human must use, because there is no free public
// API for it in this module.
export async function checkCompanyRegistry({ country, businessNumber, companyName, companiesHouseKey, fetch: fetchFn, lookup } = {}) {
  const code = String(country || "").toUpperCase();
  if (code === "GB" || code === "UK") {
    const number = String(businessNumber || "").toUpperCase().replace(/\s/g, "");
    if (!/^[A-Z0-9]{8}$/.test(number)) {
      return checkResult("registry", "manual",
        "No valid 8 character Companies House number was supplied, so a human must find the company by name first.",
        SOURCES.companiesHouseHub, { country: code, businessNumber: businessNumber || null });
    }
    if (typeof lookup === "function") {
      const profile = await lookup({ country: code, businessNumber: number });
      return parseCompaniesHouseProfile(profile, companyName);
    }
    if (!companiesHouseKey || typeof fetchFn !== "function") {
      return checkResult("registry", "manual",
        "Companies House has a free API, but it needs a free API key, which is not set here, so a human must run the lookup or set the key. A missing key is never a pass.",
        SOURCES.companiesHouseHub, { country: code, businessNumber: number });
    }
    let res;
    try {
      res = await fetchFn(`https://api.company-information.service.gov.uk/company/${number}`, {
        headers: { Authorization: `Basic ${Buffer.from(`${companiesHouseKey}:`).toString("base64")}` },
      });
    } catch (err) {
      return checkResult("registry", "manual",
        `Companies House lookup failed (${err.message}), so a human must run it instead. A failed lookup is never a pass.`,
        SOURCES.companiesHouseApi, { country: code, businessNumber: number });
    }
    if (res.status === 404) {
      return checkResult("registry", "fail",
        "Companies House has no company under this number.",
        SOURCES.companiesHouseApi, { country: code, businessNumber: number });
    }
    if (!res.ok) {
      return checkResult("registry", "manual",
        `Companies House returned HTTP ${res.status}, so a human must run the lookup instead.`,
        SOURCES.companiesHouseApi, { country: code, businessNumber: number });
    }
    return parseCompaniesHouseProfile(await res.json(), companyName);
  }
  if (code === "NG") {
    const number = String(businessNumber || "").toUpperCase().replace(/\s/g, "");
    if (!/^(RC|BN|IT|LP|LLP)[0-9]+$/.test(number)) {
      return checkResult("registry", "manual",
        "No RC or BN number in the right format was supplied, so a human must search the CAC public search by company name first.",
        SOURCES.cacSearch, { country: code, businessNumber: businessNumber || null });
    }
    if (typeof lookup === "function") {
      const record = await lookup({ country: code, businessNumber: number });
      const details = { businessNumber: number, registeredName: record?.name || null, status: record?.status || null };
      if (!record || !record.name) {
        return checkResult("registry", "fail",
          "The CAC public search found no company under this RC or BN number.",
          SOURCES.cacSearch, details);
      }
      if (String(record.status || "").toLowerCase() !== "active") {
        return checkResult("registry", "fail",
          `The CAC lists this company as "${record.status}", not Active.`,
          SOURCES.cacSearch, details);
      }
      if (companyName && !companyNamesMatch(companyName, record.name)) {
        return checkResult("registry", "fail",
          `The CAC number belongs to "${record.name}", not to "${companyName}".`,
          SOURCES.cacSearch, details);
      }
      return checkResult("registry", "pass",
        `The CAC lists "${record.name}" as Active under this number.`,
        SOURCES.cacSearch, details);
    }
    return checkResult("registry", "manual",
      "The CAC public search is free and needs no account, but it is a web form with a CAPTCHA and no public API, so a human runs it at search.cac.gov.ng and checks the name, RC number, and Active status against the certificate.",
      SOURCES.cacSearch, { country: code, businessNumber: number });
  }
  if (code === "US") {
    return checkResult("registry", "manual",
      "The United States has no single company API. Each state Secretary of State keeps its own register, so a human checks the register for the state of incorporation and matches the name and number to the certificate.",
      "No single US register URL. Check the Secretary of State site for the state of incorporation.",
      { country: code, businessNumber: businessNumber || null });
  }
  return checkResult("registry", "manual",
    `No free public API is wired for country "${code || "unknown"}", so a human checks the national business register and matches the name and number to the certificate.`,
    "No single global business register URL. Check the national register for the maker's country.",
    { country: code, businessNumber: businessNumber || null });
}

// ------------------------------------------------------------------ domain

// Parse DNS TXT answers for the TrueOrigin proof token. Records may
// come back quoted, as DNS returns them. The expected value is
// trueorigin-verify=<token>, published at _trueorigin-verify.<domain>.
export function parseTxtRecords(records, expectedToken) {
  const list = Array.isArray(records) ? records : [];
  const cleaned = list.map((r) => String(r).replace(/^"|"$/g, "").trim());
  const wanted = `trueorigin-verify=${expectedToken}`;
  const found = cleaned.find((r) => r === wanted) || null;
  return { found: found !== null, value: found, records: cleaned };
}

export function domainLabelSharesName(domain, companyName) {
  const label = String(domain || "").split(".")[0].toLowerCase();
  const tokens = companyNameTokens(companyName).map((t) => t.toLowerCase());
  return tokens.some((t) => t.length >= 4 && label.includes(t));
}

// Domain control check. dnsFetch, when supplied, queries public DNS
// through the free Google DNS-over-HTTPS endpoint, no key. Without
// DNS data the TXT part is manual, never a pass.
export async function checkDomain({ domain, email, expectedToken, txtRecords, companyName, dnsFetch } = {}) {
  const details = { domain: domain || null, email: email || null };
  if (!domain) {
    return checkResult("domain", "manual",
      "No company domain was supplied, so a human must ask the maker for its domain and company email before this check can run. A missing domain is not a fail, it is unfinished evidence.",
      SOURCES.dnsGoogle, details);
  }
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(domain)) {
    return checkResult("domain", "fail",
      "The supplied domain is not a valid domain name.",
      SOURCES.dnsGoogle, details);
  }
  const emailDomain = String(email || "").split("@")[1] || "";
  if (!email) {
    return checkResult("domain", "manual",
      `No company email was supplied, so a human must confirm the maker emails from "${domain}".`,
      SOURCES.dnsGoogle, details);
  }
  if (emailDomain.toLowerCase() !== domain.toLowerCase()) {
    return checkResult("domain", "fail",
      `The company email does not come from the claimed domain "${domain}". A real producer emails from its own domain.`,
      SOURCES.dnsGoogle, { ...details, emailDomain: emailDomain || null });
  }
  details.emailMatchesDomain = true;
  let records = txtRecords;
  if (!records && typeof dnsFetch === "function") {
    try {
      const res = await dnsFetch(`${SOURCES.dnsGoogle}?name=_trueorigin-verify.${encodeURIComponent(domain)}&type=TXT`);
      const data = await res.json();
      records = (data.Answer || []).map((a) => a.data);
    } catch (err) {
      return checkResult("domain", "manual",
        `Public DNS lookup failed (${err.message}), so a human must check the TXT record instead. A failed lookup is never a pass.`,
        SOURCES.dnsGoogle, details);
    }
  }
  if (!records) {
    return checkResult("domain", "manual",
      "The email comes from the claimed domain, but no DNS TXT record was checked, so a human must confirm the maker published trueorigin-verify=<token> at _trueorigin-verify.<domain>.",
      SOURCES.dnsGoogle, details);
  }
  const parsed = parseTxtRecords(records, expectedToken);
  details.txtFound = parsed.found;
  if (!parsed.found) {
    return checkResult("domain", "fail",
      "The DNS TXT proof was checked and the token is not there, so this maker does not control the claimed domain.",
      SOURCES.dnsGoogle, details);
  }
  if (companyName && !domainLabelSharesName(domain, companyName)) {
    return checkResult("domain", "manual",
      `The TXT proof is present, so this maker controls "${domain}", but the domain shares no word with the company name "${companyName}", which is how a scammer domain looks, so a human must confirm this is the real company domain and not a lookalike.`,
      SOURCES.dnsGoogle, { ...details, scammerSignal: true });
  }
  return checkResult("domain", "pass",
    "The company email comes from the claimed domain, and the DNS TXT proof is published there, so this maker controls the domain.",
    SOURCES.dnsGoogle, details);
}

// --------------------------------------------------------------- trademark

// Parse WIPO Global Brand Database results, supplied as a fixture or
// by a human who ran the free web search. A record is an exact mark
// with the same owner and a live status. The database has no public
// API, so without results this check is manual.
export function parseWipoResults(results, { brand, owner } = {}) {
  const list = Array.isArray(results) ? results : [];
  const wanted = String(brand || "").trim().toLowerCase();
  const exact = list.filter((r) => String(r.mark || "").trim().toLowerCase() === wanted);
  const live = exact.filter((r) => /registered|live|valid/i.test(String(r.status || "")));
  const own = live.filter((r) => owner && companyNamesMatch(owner, r.owner || ""));
  if (own.length > 0) {
    return checkResult("trademark", "pass",
      `WIPO Global Brand Database shows "${brand}" registered to "${own[0].owner}".`,
      SOURCES.wipoBrandDb, { brand, owner, matches: own.length });
  }
  if (live.length > 0) {
    return checkResult("trademark", "fail",
      `WIPO Global Brand Database shows "${brand}" registered to a different owner, "${live[0].owner}", which supports a dispute against this maker.`,
      SOURCES.wipoBrandDb, { brand, owner, conflictingOwner: live[0].owner });
  }
  return checkResult("trademark", "manual",
    `No exact live match for "${brand}" was found in the WIPO results supplied, so a human must search the free Global Brand Database. No match here is not proof the mark is free.`,
    SOURCES.wipoBrandDb, { brand, owner, matches: 0 });
}

export async function checkTrademark({ brand, owner, results } = {}) {
  if (!brand) {
    return checkResult("trademark", "manual",
      "No brand name was supplied, so there is nothing to check against the trademark database.",
      SOURCES.wipoBrandDb, { brand: null });
  }
  if (!results) {
    return checkResult("trademark", "manual",
      "The WIPO Global Brand Database is a free public web search with no public API, so a human runs it at branddb.wipo.int and checks whether the brand is registered to this company or to someone else.",
      SOURCES.wipoBrandDb, { brand, owner: owner || null });
  }
  return parseWipoResults(results, { brand, owner });
}

// ------------------------------------------------------------- run it all

// Deterministic small hash, pure JavaScript, no builtins, so this
// module still loads in a browser. Used only to derive the free
// fallback GTIN digits from a maker identity, never for security.
// Returns a string of decimal digits of the requested length.
export function deterministicDigits(seed, length) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  const s = String(seed || "");
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 = Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 = Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  let out = "";
  let a = (h1 >>> 0) % 100000;
  let b = (h2 >>> 0) % 100000;
  while (out.length < length) {
    out += String(a).padStart(5, "0") + String(b).padStart(5, "0");
    a = (a * 7919 + 104729) % 100000;
    b = (b * 104729 + 7919) % 100000;
  }
  return out.slice(0, length);
}

// Free fallback identifier, v0.8-verify. The audit found that
// Verified requires a GS1 company prefix, which costs money, so
// a small producer without GS1 could never get Green, which
// contradicts "free". The fallback is a TrueOrigin Producer ID,
// not a GS1 licence, and the scan says so plainly.
//
// The fallback GTIN is 14 digits in the GS1 restricted
// circulation range: it starts 02, a range GS1 reserves for
// internal use and never allocates as a company prefix, so it
// cannot collide with a real GS1 licence. The remaining digits
// are derived from the maker identity, and the last digit is a
// real GS1 check digit, so the number passes validateGtin. A
// fallback product is never presented as GS1 verified: the
// verification path is "trueorigin-free-id", and the scan shows
// "Verified via TrueOrigin free ID, not GS1".
export function generateFallbackGtin({ companyName, businessNumber, country } = {}) {
  const seed = `${String(country || "").toUpperCase()}|${String(businessNumber || "").trim()}|${String(companyName || "").trim().toLowerCase()}`;
  const middle = deterministicDigits(seed, 11);
  const first13 = `02${middle}`;
  return first13 + gtinCheckDigit(first13);
}

export function checkFallback({ companyName, businessNumber, country, gtin } = {}) {
  const details = { gtin: gtin || null, path: "trueorigin-free-id" };
  if (!companyName || !businessNumber || !country) {
    return checkResult("fallback", "manual",
      "A free TrueOrigin ID needs a company name, a business registration number, and a country, so a human must confirm those first.",
      "TrueOrigin free ID, no GS1 licence. See verification/README.md.", details);
  }
  const expected = generateFallbackGtin({ companyName, businessNumber, country });
  if (!validateGtin(gtin)) {
    return checkResult("fallback", "fail",
      "The fallback GTIN fails the GS1 check digit, so it is not a valid fallback number.",
      "TrueOrigin free ID, no GS1 licence. See verification/README.md.", details);
  }
  if (gtin !== expected) {
    return checkResult("fallback", "fail",
      "The fallback GTIN does not match the one derived from this company name, business number, and country, so it does not belong to this maker.",
      "TrueOrigin free ID, no GS1 licence. See verification/README.md.", { ...details, expected });
  }
  return checkResult("fallback", "pass",
    "The fallback GTIN is in the GS1 restricted circulation range, 02, and matches this maker. This is a TrueOrigin free ID, not a GS1 licence.",
    "TrueOrigin free ID, no GS1 licence. See verification/README.md.", details);
}

// Fallback run: the same checks as runAllChecks, but the GS1 check
// is replaced by the free fallback check, for a producer with no
// GS1 licence. Recommendation rules are the same, with the path
// recorded, so the scan can say "Verified via TrueOrigin free ID,
// not GS1" instead of pretending to be GS1 verified.
export async function runFallbackChecks(input = {}, opts = {}) {
  const {
    makerAddress = null,
    companyName,
    businessNumber,
    country,
    gtin,
    domain,
    email,
    brand,
    labAttestation = false,
  } = input;
  const checks = [];
  checks.push(checkFallback({ companyName, businessNumber, country, gtin }));
  checks.push(await checkCompanyRegistry({
    country, businessNumber, companyName,
    companiesHouseKey: opts.companiesHouseKey, fetch: opts.fetch, lookup: opts.registryLookup,
  }));
  checks.push(await checkDomain({
    domain, email, expectedToken: input.domainToken, txtRecords: input.txtRecords || opts.txtRecords,
    companyName, dnsFetch: opts.dnsFetch,
  }));
  checks.push(await checkTrademark({ brand: brand || companyName, owner: companyName, results: opts.trademarkResults }));

  const byName = Object.fromEntries(checks.map((c) => [c.check, c]));
  const anyFail = checks.some((c) => c.result === "fail");
  const anyManual = checks.some((c) => c.result === "manual");
  const corePass = ["fallback", "registry", "domain"].every((n) => byName[n].result === "pass");
  const labOk = labAttestation === true || (labAttestation && labAttestation.verified === true);
  let recommendation;
  if (anyFail) recommendation = "Unverified";
  else if (corePass && byName.trademark.result === "pass" && labOk) recommendation = "Certified";
  else if (corePass) recommendation = "Verified";
  else recommendation = "Pending";
  return {
    makerAddress,
    companyName: companyName || null,
    gs1CompanyPrefix: null,
    fallbackGtin: gtin || null,
    domain: domain || null,
    businessNumber: businessNumber || null,
    country: country || null,
    verificationPath: "trueorigin-free-id",
    checks,
    recommendation,
    humanReviewRequired: anyFail || anyManual,
    labAttestation: labAttestation === true ? true : (labAttestation || false),
    checkedAt: new Date().toISOString(),
  };
}

// One verification result, in the format the v0.4 human review and the
// v0.6 relayer use later. The relayer must reject a Live batch when an
// automatic check fails, and must send anything manual to a human.
// Recommendation rules:
// - Certified: every check passes and a lab attestation is on file.
// - Verified: GS1, registry, and domain pass. Trademark may be manual,
//   because a trademark check is for disputes, not a Verified gate, but
//   a trademark fail blocks Verified.
// - Pending: no fail, but at least one check is manual.
// - Unverified: any check fails. The maker may have mistyped a number,
//   or may be a scammer, and only a human can tell which.
export async function runAllChecks(input = {}, opts = {}) {
  const {
    makerAddress = null,
    companyName,
    gs1CompanyPrefix,
    gtin,
    domain,
    email,
    businessNumber,
    country,
    brand,
    labAttestation = false,
  } = input;
  const checks = [];
  checks.push(await checkGS1({ gtin, gs1CompanyPrefix, companyName, lookup: opts.gs1Lookup }));
  checks.push(await checkCompanyRegistry({
    country, businessNumber, companyName,
    companiesHouseKey: opts.companiesHouseKey, fetch: opts.fetch, lookup: opts.registryLookup,
  }));
  checks.push(await checkDomain({
    domain, email, expectedToken: input.domainToken, txtRecords: input.txtRecords || opts.txtRecords,
    companyName, dnsFetch: opts.dnsFetch,
  }));
  checks.push(await checkTrademark({ brand: brand || companyName, owner: companyName, results: opts.trademarkResults }));

  const byName = Object.fromEntries(checks.map((c) => [c.check, c]));
  const anyFail = checks.some((c) => c.result === "fail");
  const anyManual = checks.some((c) => c.result === "manual");
  const corePass = ["gs1", "registry", "domain"].every((n) => byName[n].result === "pass");
  // A lab attestation can be a plain true, from the v0.7 fixture,
  // or a verified object from verification/labs.mjs, which checks
  // the lab is in the registry and signed the exact message. An
  // unverified object does not count toward Certified.
  const labOk = labAttestation === true || (labAttestation && labAttestation.verified === true);
  let recommendation;
  if (anyFail) recommendation = "Unverified";
  else if (corePass && byName.trademark.result === "pass" && labOk) recommendation = "Certified";
  else if (corePass) recommendation = "Verified";
  else recommendation = "Pending";
  return {
    makerAddress,
    companyName: companyName || null,
    gs1CompanyPrefix: gs1CompanyPrefix || null,
    domain: domain || null,
    businessNumber: businessNumber || null,
    country: country || null,
    verificationPath: "gs1",
    checks,
    recommendation,
    humanReviewRequired: anyFail || anyManual,
    labAttestation: labAttestation === true ? true : (labAttestation || false),
    checkedAt: new Date().toISOString(),
  };
}
