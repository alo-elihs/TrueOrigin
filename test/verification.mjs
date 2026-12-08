// TrueOrigin v0.7 verification tests. Fixtures only, no network, no
// key, no paid service. Run: node --test test/verification.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateGtin,
  gtinCheckDigit,
  gs1PrefixMatchesGtin,
  checkGS1,
  checkCompanyRegistry,
  parseCompaniesHouseProfile,
  checkDomain,
  parseTxtRecords,
  checkTrademark,
  parseWipoResults,
  runAllChecks,
  companyNamesMatch,
  checkBrasilApi,
  parseBrasilApiRecord,
  checkVatNumber,
  parseViesResult,
  checkSecEdgar,
  parseSecEdgarSubmission,
  checkGleif,
  parseGleifRecord,
  checkOpenCorporates,
  parseOpenCorporatesCompanies,
  registryCheckForCountry,
  EU_COUNTRIES,
} from "../verification/checks.mjs";

// Fixture fetch: map a URL substring to { status, body }.
// Anything not in the map returns 404. A body of "throw"
// makes the fetch throw, to prove a failed call is manual.
function fixtureFetch(map) {
  return async (url) => {
    for (const [key, value] of Object.entries(map)) {
      if (String(url).includes(key)) {
        if (value === "throw") throw new Error("network down");
        return { status: value.status, ok: value.status >= 200 && value.status < 300, json: async () => value.body };
      }
    }
    return { status: 404, ok: false, json: async () => ({}) };
  };
}

const HONEY_GTIN = "09506000134352";
const OLIVE_GTIN = "09506000134369";

test("GTIN check digit accepts both demo GTINs", () => {
  assert.equal(validateGtin(HONEY_GTIN), true);
  assert.equal(validateGtin(OLIVE_GTIN), true);
  assert.equal(gtinCheckDigit(HONEY_GTIN.slice(0, 13)), "2");
  assert.equal(gtinCheckDigit(OLIVE_GTIN.slice(0, 13)), "9");
});

test("GTIN check digit rejects a wrong digit, a short code, and a letter", () => {
  assert.equal(validateGtin("09506000134353"), false);
  assert.equal(validateGtin("0950600013435"), false);
  assert.equal(validateGtin("0950600013435A"), false);
  assert.equal(validateGtin(""), false);
});

test("GS1 prefix parsing: the prefix must be the start of the GTIN after the indicator digit", () => {
  assert.equal(gs1PrefixMatchesGtin(HONEY_GTIN, "950600013"), true);
  assert.equal(gs1PrefixMatchesGtin(HONEY_GTIN, "12345678"), false);
  assert.equal(gs1PrefixMatchesGtin(HONEY_GTIN, "9506000134352"), false);
  assert.equal(gs1PrefixMatchesGtin(HONEY_GTIN, "ABC"), false);
});

test("GS1 check with no lookup returns manual, never pass, even when the check digit passes", async () => {
  const result = await checkGS1({ gtin: HONEY_GTIN, gs1CompanyPrefix: "950600013", companyName: "Sunrise Bee Farm" });
  assert.equal(result.result, "manual");
  assert.equal(result.details.checkDigit, "pass");
  assert.equal(result.details.prefixMatchesGtin, true);
  assert.match(result.source, /gepir\.gs1\.org/);
});

test("GS1 check fails when the prefix does not belong to the GTIN", async () => {
  const result = await checkGS1({ gtin: HONEY_GTIN, gs1CompanyPrefix: "12345678", companyName: "Sunrise Bee Farm" });
  assert.equal(result.result, "fail");
});

test("Companies House response parsing: active and matching passes, dissolved or a different company fails", () => {
  const active = parseCompaniesHouseProfile({
    company_number: "12345678",
    company_name: "EXAMPLE FOODS LTD",
    company_status: "active",
    type: "ltd",
    date_of_creation: "2019-04-02",
  }, "Example Foods Ltd");
  assert.equal(active.result, "pass");

  const dissolved = parseCompaniesHouseProfile({
    company_number: "12345678",
    company_name: "EXAMPLE FOODS LTD",
    company_status: "dissolved",
    type: "ltd",
    date_of_creation: "2019-04-02",
  }, "Example Foods Ltd");
  assert.equal(dissolved.result, "fail");

  const wrongCompany = parseCompaniesHouseProfile({
    company_number: "12345678",
    company_name: "ANOTHER FOODS LTD",
    company_status: "active",
    type: "ltd",
    date_of_creation: "2019-04-02",
  }, "Example Foods Ltd");
  assert.equal(wrongCompany.result, "fail");

  const missing = parseCompaniesHouseProfile(null, "Example Foods Ltd");
  assert.equal(missing.result, "fail");
});

test("Companies House check without a key returns manual, never pass", async () => {
  const result = await checkCompanyRegistry({ country: "GB", businessNumber: "12345678", companyName: "Example Foods Ltd" });
  assert.equal(result.result, "manual");
  assert.match(result.reason, /free API key/);
});

test("CAC check with no RC number returns manual with the public search as the source", async () => {
  const result = await checkCompanyRegistry({ country: "NG", businessNumber: null, companyName: "Sunrise Bee Farm" });
  assert.equal(result.result, "manual");
  assert.equal(result.source, "https://icrp.cac.gov.ng/public-search/");
});

// ------------------------------------------- v0.9.1: Brazil, BrasilAPI

test("BrasilAPI parsing: ATIVA and matching passes, not active or a different company fails, no record is manual", () => {
  const active = parseBrasilApiRecord({
    cnpj: "33000167000101",
    razao_social: "PETROLEO BRASILEIRO S A PETROBRAS",
    descricao_situacao_cadastral: "ATIVA",
  }, "Petroleo Brasileiro S A Petrobras");
  assert.equal(active.result, "pass");

  const closed = parseBrasilApiRecord({
    cnpj: "33000167000101",
    razao_social: "PETROLEO BRASILEIRO S A PETROBRAS",
    descricao_situacao_cadastral: "BAIXADA",
  }, "Petroleo Brasileiro S A Petrobras");
  assert.equal(closed.result, "fail");

  const wrong = parseBrasilApiRecord({
    cnpj: "33000167000101",
    razao_social: "PETROLEO BRASILEIRO S A PETROBRAS",
    descricao_situacao_cadastral: "ATIVA",
  }, "Another Foods Ltd");
  assert.equal(wrong.result, "fail");

  const missing = parseBrasilApiRecord(null, "Petroleo Brasileiro S A Petrobras");
  assert.equal(missing.result, "manual");
});

test("BrasilAPI live shape: fixture fetch passes for Petrobras, 404 is manual never fail, a failed call is manual never pass", async () => {
  const fetchOk = fixtureFetch({
    "brasilapi.com.br": { status: 200, body: { cnpj: "33000167000101", razao_social: "PETROLEO BRASILEIRO S A PETROBRAS", descricao_situacao_cadastral: "ATIVA" } },
  });
  const pass = await checkBrasilApi({ businessNumber: "33.000.167/0001-01", companyName: "Petroleo Brasileiro S A Petrobras", fetch: fetchOk });
  assert.equal(pass.result, "pass");

  const fetch404 = fixtureFetch({ "brasilapi.com.br": { status: 404, body: { message: "CNPJ not found" } } });
  const notFound = await checkBrasilApi({ businessNumber: "33000167000101", companyName: "Petroleo Brasileiro S A Petrobras", fetch: fetch404 });
  assert.equal(notFound.result, "manual");

  const fetchDown = fixtureFetch({ "brasilapi.com.br": "throw" });
  const down = await checkBrasilApi({ businessNumber: "33000167000101", companyName: "Petroleo Brasileiro S A Petrobras", fetch: fetchDown });
  assert.equal(down.result, "manual");

  const badFormat = await checkBrasilApi({ businessNumber: "123", companyName: "Petroleo Brasileiro S A Petrobras", fetch: fetchOk });
  assert.equal(badFormat.result, "manual");
});

test("Brazil registry dispatch uses BrasilAPI, no key needed", async () => {
  const fetchOk = fixtureFetch({
    "brasilapi.com.br": { status: 200, body: { cnpj: "33000167000101", razao_social: "PETROLEO BRASILEIRO S A PETROBRAS", descricao_situacao_cadastral: "ATIVA" } },
  });
  const result = await checkCompanyRegistry({ country: "BR", businessNumber: "33000167000101", companyName: "Petroleo Brasileiro S A Petrobras", fetch: fetchOk });
  assert.equal(result.result, "pass");
  assert.match(result.source, /brasilapi/);
});

// ------------------------------------------- v0.9.1: EU VAT, VIES

test("VIES parsing: valid and matching passes, invalid fails, wrong name fails, withheld name and unavailable are manual", () => {
  const pass = parseViesResult({ isValid: true, vatNumber: "136743193", name: "Example GmbH", address: "Berlin" }, "Example GmbH");
  assert.equal(pass.result, "pass");
  assert.equal(pass.details.vatValidated, true);
  assert.match(pass.reason, /not incorporation/);

  const invalid = parseViesResult({ isValid: false, userError: "INVALID", name: "---", address: "---" }, "Example GmbH");
  assert.equal(invalid.result, "fail");

  const wrong = parseViesResult({ isValid: true, name: "Other GmbH", address: "Munich" }, "Example GmbH");
  assert.equal(wrong.result, "fail");

  const withheld = parseViesResult({ isValid: true, name: "---", address: "---" }, "Example GmbH");
  assert.equal(withheld.result, "manual");

  const down = parseViesResult({ isValid: false, userError: "MS_UNAVAILABLE", name: "---", address: "---" }, "Example GmbH");
  assert.equal(down.result, "manual");
});

test("VIES fetch: fixture passes for an EU maker, and an EU maker with no VAT number is manual", async () => {
  const fetchOk = fixtureFetch({
    "ec.europa.eu": { status: 200, body: { isValid: true, vatNumber: "136743193", name: "Example GmbH", address: "Berlin", userError: "VALID" } },
  });
  const pass = await checkVatNumber({ country: "DE", vatNumber: "DE136743193", companyName: "Example GmbH", fetch: fetchOk });
  assert.equal(pass.result, "pass");

  const registry = await checkCompanyRegistry({ country: "DE", businessNumber: "HRB12345", vatNumber: "DE136743193", companyName: "Example GmbH", fetch: fetchOk });
  assert.equal(registry.result, "pass");
  assert.match(registry.source, /vies/);

  const noVat = await checkCompanyRegistry({ country: "DE", businessNumber: "HRB12345", companyName: "Example GmbH", fetch: fetchOk });
  assert.equal(noVat.result, "manual");
  assert.match(noVat.reason, /No VAT number/);

  const notEu = await checkVatNumber({ country: "GB", vatNumber: "GB123456789", companyName: "Example Foods Ltd", fetch: fetchOk });
  assert.equal(notEu.result, "manual");
});

// ------------------------------------------- v0.9.1: US, SEC EDGAR

test("SEC EDGAR parsing: Apple passes, a different company fails, no record is manual", () => {
  const apple = parseSecEdgarSubmission({ cik: "0000320193", name: "Apple Inc.", tickers: ["AAPL"], entityType: "operating" }, "Apple Inc.");
  assert.equal(apple.result, "pass");

  const wrong = parseSecEdgarSubmission({ cik: "0000320193", name: "Apple Inc.", tickers: ["AAPL"] }, "Another Foods Ltd");
  assert.equal(wrong.result, "fail");

  const missing = parseSecEdgarSubmission(null, "Apple Inc.");
  assert.equal(missing.result, "manual");
});

test("SEC EDGAR fetch: CIK lookup passes, ticker lookup passes through the ticker file, unknown ticker is manual", async () => {
  const fetchOk = fixtureFetch({
    "data.sec.gov": { status: 200, body: { cik: "0000320193", name: "Apple Inc.", tickers: ["AAPL"], entityType: "operating" } },
    "company_tickers.json": { status: 200, body: { "0": { cik_str: 320193, ticker: "AAPL", title: "Apple Inc." } } },
  });
  const byCik = await checkSecEdgar({ businessNumber: "320193", companyName: "Apple Inc.", fetch: fetchOk });
  assert.equal(byCik.result, "pass");

  const byTicker = await checkSecEdgar({ ticker: "AAPL", companyName: "Apple Inc.", fetch: fetchOk });
  assert.equal(byTicker.result, "pass");

  const unknown = await checkSecEdgar({ ticker: "ZZZZ", companyName: "No Such Co", fetch: fetchOk });
  assert.equal(unknown.result, "manual");

  const dispatch = await checkCompanyRegistry({ country: "US", businessNumber: "320193", companyName: "Apple Inc.", fetch: fetchOk });
  assert.equal(dispatch.result, "pass");
  assert.match(dispatch.source, /sec\.gov/);

  const privateCo = await checkCompanyRegistry({ country: "US", businessNumber: null, companyName: "Small Farm Co", fetch: fetchOk });
  assert.equal(privateCo.result, "manual");
  assert.match(privateCo.reason, /no single company register/);
});

// ------------------------------------------- v0.9.1: GLEIF, any country

test("GLEIF parsing: ACTIVE and matching passes, inactive or wrong country or wrong name fails, no record fails", () => {
  // Real GLEIF shape, verified live against Apple Inc.: the
  // entity status is entity.status, the jurisdiction is
  // "US-CA", and the local number is entity.registeredAs.
  const record = {
    id: "HWUPKR0MPOU8FGXBT394",
    attributes: {
      lei: "HWUPKR0MPOU8FGXBT394",
      entity: { legalName: { name: "Apple Inc." }, jurisdiction: "US-CA", status: "ACTIVE", registeredAs: "320193" },
      registration: { status: "ISSUED" },
    },
  };
  const pass = parseGleifRecord(record, { companyName: "Apple Inc.", country: "US", businessNumber: "320193" });
  assert.equal(pass.result, "pass");

  const inactive = parseGleifRecord({ ...record, attributes: { ...record.attributes, entity: { ...record.attributes.entity, status: "INACTIVE" } } }, { companyName: "Apple Inc.", country: "US" });
  assert.equal(inactive.result, "fail");

  const wrongCountry = parseGleifRecord(record, { companyName: "Apple Inc.", country: "GB" });
  assert.equal(wrongCountry.result, "fail");

  const wrongName = parseGleifRecord(record, { companyName: "Another Foods Ltd", country: "US" });
  assert.equal(wrongName.result, "fail");

  const missing = parseGleifRecord(null, { companyName: "Apple Inc.", country: "US" });
  assert.equal(missing.result, "fail");
});

test("GLEIF fetch: a supplied LEI passes for any country, a 404 for a made up LEI fails, no LEI is manual", async () => {
  // The GLEIF single record endpoint returns { data: {...} },
  // in JSON:API, so the fixture uses that shape.
  const single = await checkGleif({ lei: "HWUPKR0MPOU8FGXBT394", companyName: "Apple Inc.", country: "US", fetch: async () => ({ status: 200, ok: true, json: async () => ({ data: { id: "HWUPKR0MPOU8FGXBT394", attributes: { lei: "HWUPKR0MPOU8FGXBT394", entity: { legalName: { name: "Apple Inc." }, jurisdiction: "US-CA", status: "ACTIVE", registeredAs: "320193" }, registration: { status: "ISSUED" } } } }) }) });
  assert.equal(single.result, "pass");

  const notFound = await checkGleif({ lei: "AAAAAAAAAAAAAAAAAAAA", companyName: "Apple Inc.", country: "US", fetch: async () => ({ status: 404, ok: false, json: async () => ({}) }) });
  assert.equal(notFound.result, "fail");

  const noLei = await checkGleif({ companyName: "Apple Inc.", country: "US", fetch: async () => ({ status: 200, ok: true, json: async () => ({}) }) });
  assert.equal(noLei.result, "manual");

  const anyCountry = await checkCompanyRegistry({ country: "KE", businessNumber: null, lei: "HWUPKR0MPOU8FGXBT394", companyName: "Apple Inc.", fetch: async () => ({ status: 200, ok: true, json: async () => ({ data: { id: "HWUPKR0MPOU8FGXBT394", attributes: { lei: "HWUPKR0MPOU8FGXBT394", entity: { legalName: { name: "Apple Inc." }, jurisdiction: "US-CA", status: "ACTIVE", registeredAs: "320193" }, registration: { status: "ISSUED" } } } }) }) });
  // Jurisdiction US does not match country KE, so this is a fail, not a pass.
  assert.equal(anyCountry.result, "fail");
});

// ------------------------------------------- v0.9.1: OpenCorporates

test("OpenCorporates parsing: Active and matching passes, not found is manual never fail, dissolved fails, RC digits match", () => {
  const pass = parseOpenCorporatesCompanies(
    [{ company: { name: "SUNRISE BEE FARM LTD", company_number: "123456", current_status: "Active", jurisdiction_code: "ng" } }],
    { companyName: "Sunrise Bee Farm", country: "NG", businessNumber: "RC123456" });
  assert.equal(pass.result, "pass");

  const notFound = parseOpenCorporatesCompanies([], { companyName: "Sunrise Bee Farm", country: "NG", businessNumber: "RC123456" });
  assert.equal(notFound.result, "manual");

  const dissolved = parseOpenCorporatesCompanies(
    [{ name: "SUNRISE BEE FARM LTD", company_number: "123456", current_status: "Dissolved", jurisdiction_code: "ng" }],
    { companyName: "Sunrise Bee Farm", country: "NG", businessNumber: "RC123456" });
  assert.equal(dissolved.result, "fail");

  const wrongName = parseOpenCorporatesCompanies(
    [{ name: "OTHER FOODS LTD", company_number: "123456", current_status: "Active", jurisdiction_code: "ng" }],
    { companyName: "Sunrise Bee Farm", country: "NG", businessNumber: "RC123456" });
  assert.equal(wrongName.result, "fail");
});

test("OpenCorporates fetch: no token is manual, a 401 is manual, a fixture record passes", async () => {
  const noToken = await checkOpenCorporates({ country: "NG", businessNumber: "RC123456", companyName: "Sunrise Bee Farm", fetch: fixtureFetch({}) });
  assert.equal(noToken.result, "manual");
  assert.match(noToken.reason, /free API token/);

  const badToken = await checkOpenCorporates({ country: "NG", businessNumber: "RC123456", companyName: "Sunrise Bee Farm", token: "bad-token", fetch: async () => ({ status: 401, ok: false, json: async () => ({}) }) });
  assert.equal(badToken.result, "manual");

  const fetchOk = fixtureFetch({
    "api.opencorporates.com": { status: 200, body: { results: { companies: [{ company: { name: "SUNRISE BEE FARM LTD", company_number: "123456", current_status: "Active", jurisdiction_code: "ng" } }] } } },
  });
  const pass = await checkOpenCorporates({ country: "NG", businessNumber: "RC123456", companyName: "Sunrise Bee Farm", token: "free-token", fetch: fetchOk });
  assert.equal(pass.result, "pass");

  const ngDispatch = await checkCompanyRegistry({ country: "NG", businessNumber: "RC123456", companyName: "Sunrise Bee Farm", openCorporatesToken: "free-token", fetch: fetchOk });
  assert.equal(ngDispatch.result, "pass");

  const ngNoToken = await checkCompanyRegistry({ country: "NG", businessNumber: "RC123456", companyName: "Sunrise Bee Farm", fetch: fetchOk });
  assert.equal(ngNoToken.result, "manual");
  assert.match(ngNoToken.reason, /CAC public search/);
});

// ------------------------------------------- v0.9.1: country table

test("registryCheckForCountry tells the truth per country", () => {
  assert.equal(registryCheckForCountry("GB").automatic, true);
  assert.match(registryCheckForCountry("GB").source, /company-information/);
  assert.equal(registryCheckForCountry("BR").automatic, true);
  assert.equal(registryCheckForCountry("NG").automatic, true);
  assert.match(registryCheckForCountry("NG").note, /no public API/);
  assert.equal(registryCheckForCountry("US").automatic, true);
  assert.equal(registryCheckForCountry("FR").automatic, true);
  assert.equal(EU_COUNTRIES.has("FR"), true);
  assert.equal(EU_COUNTRIES.has("GB"), false);
  assert.equal(registryCheckForCountry("XX").automatic, false);
  assert.equal(registryCheckForCountry("KE").automatic, false);
});

test("Domain TXT proof parsing: quoted token found, absent token not found", () => {
  assert.equal(parseTxtRecords(['"trueorigin-verify=TO-EXAMPLE-1234"', '"v=spf1 -all"'], "TO-EXAMPLE-1234").found, true);
  assert.equal(parseTxtRecords(['"v=spf1 -all"'], "TO-EXAMPLE-1234").found, false);
  assert.equal(parseTxtRecords([], "TO-EXAMPLE-1234").found, false);
});

test("Scammer case: a domain that shares no word with the company name is flagged manual with a scammer signal, not passed", async () => {
  const result = await checkDomain({
    domain: "freshgoodsmarket.com",
    email: "sales@freshgoodsmarket.com",
    expectedToken: "TO-SCAM-1",
    txtRecords: ['"trueorigin-verify=TO-SCAM-1"'],
    companyName: "Sunrise Bee Farm",
  });
  assert.equal(result.result, "manual");
  assert.equal(result.details.scammerSignal, true);
  assert.match(result.reason, /lookalike/);
});

test("Domain check fails when the email does not come from the claimed domain", async () => {
  const result = await checkDomain({
    domain: "sunrisebeefarm.com",
    email: "sales@gmail.com",
    expectedToken: "TO-1",
    txtRecords: ['"trueorigin-verify=TO-1"'],
    companyName: "Sunrise Bee Farm",
  });
  assert.equal(result.result, "fail");
});

test("Trademark parsing: own mark passes, another owner fails, no match is manual", () => {
  const own = parseWipoResults(
    [{ mark: "Example Foods", owner: "Example Foods Ltd", status: "Registered", jurisdictions: ["GB"] }],
    { brand: "Example Foods", owner: "Example Foods Ltd" });
  assert.equal(own.result, "pass");

  const conflict = parseWipoResults(
    [{ mark: "Example Foods", owner: "Rival Foods Ltd", status: "Registered", jurisdictions: ["GB"] }],
    { brand: "Example Foods", owner: "Example Foods Ltd" });
  assert.equal(conflict.result, "fail");
  assert.match(conflict.reason, /different owner/);

  const none = parseWipoResults([], { brand: "Example Foods", owner: "Example Foods Ltd" });
  assert.equal(none.result, "manual");
});

test("Trademark check with no results is manual, with the WIPO database as the source", async () => {
  const result = await checkTrademark({ brand: "Example Foods", owner: "Example Foods Ltd" });
  assert.equal(result.result, "manual");
  assert.equal(result.source, "https://branddb.wipo.int/");
});

test("A failed automatic check falls back to Unverified with human review, never to a pass", async () => {
  const result = await runAllChecks({
    companyName: "Example Foods Ltd",
    country: "GB",
    gtin: "01234567800011",
    gs1CompanyPrefix: "12345678",
    businessNumber: "12345678",
    domain: "examplefoods.co.uk",
    email: "hello@examplefoods.co.uk",
    domainToken: "TO-EXAMPLE-1234",
    brand: "Example Foods",
  }, {
    gs1Lookup: async () => ({ found: true, companyName: "Example Foods Ltd", gs1CompanyPrefix: "12345678" }),
    registryLookup: async () => ({
      company_number: "12345678",
      company_name: "EXAMPLE FOODS LTD",
      company_status: "dissolved",
      type: "ltd",
      date_of_creation: "2019-04-02",
    }),
    trademarkResults: [{ mark: "Example Foods", owner: "Example Foods Ltd", status: "Registered", jurisdictions: ["GB"] }],
    txtRecords: ['"trueorigin-verify=TO-EXAMPLE-1234"'],
  });
  assert.equal(result.checks.find((c) => c.check === "registry").result, "fail");
  assert.equal(result.recommendation, "Unverified");
  assert.equal(result.humanReviewRequired, true);
});

test("A lookup that errors falls back to manual and Pending, never to a pass", async () => {
  const result = await runAllChecks({
    companyName: "Example Foods Ltd",
    country: "GB",
    gtin: "01234567800011",
    gs1CompanyPrefix: "12345678",
    businessNumber: "12345678",
    domain: "examplefoods.co.uk",
    email: "hello@examplefoods.co.uk",
    domainToken: "TO-EXAMPLE-1234",
    brand: "Example Foods",
  }, {
    gs1Lookup: async () => { throw new Error("network down"); },
    registryLookup: async () => ({
      company_number: "12345678",
      company_name: "EXAMPLE FOODS LTD",
      company_status: "active",
      type: "ltd",
      date_of_creation: "2019-04-02",
    }),
    trademarkResults: [{ mark: "Example Foods", owner: "Example Foods Ltd", status: "Registered", jurisdictions: ["GB"] }],
    txtRecords: ['"trueorigin-verify=TO-EXAMPLE-1234"'],
  });
  assert.equal(result.checks.find((c) => c.check === "gs1").result, "manual");
  assert.equal(result.recommendation, "Pending");
  assert.equal(result.humanReviewRequired, true);
});

test("runAllChecks happy path: fixtures give Verified, and Certified with a lab attestation", async () => {
  const base = {
    companyName: "Example Foods Ltd",
    country: "GB",
    gtin: "01234567800011",
    gs1CompanyPrefix: "12345678",
    businessNumber: "12345678",
    domain: "examplefoods.co.uk",
    email: "hello@examplefoods.co.uk",
    domainToken: "TO-EXAMPLE-1234",
    brand: "Example Foods",
  };
  const opts = {
    gs1Lookup: async () => ({ found: true, companyName: "Example Foods Ltd", gs1CompanyPrefix: "12345678" }),
    registryLookup: async () => ({
      company_number: "12345678",
      company_name: "EXAMPLE FOODS LTD",
      company_status: "active",
      type: "ltd",
      date_of_creation: "2019-04-02",
    }),
    trademarkResults: [{ mark: "Example Foods", owner: "Example Foods Ltd", status: "Registered", jurisdictions: ["GB"] }],
    txtRecords: ['"trueorigin-verify=TO-EXAMPLE-1234"'],
  };
  const verified = await runAllChecks(base, opts);
  assert.equal(verified.recommendation, "Verified");
  assert.equal(verified.humanReviewRequired, false);
  assert.deepEqual(verified.checks.map((c) => c.result), ["pass", "pass", "pass", "pass"]);

  const certified = await runAllChecks({ ...base, labAttestation: true }, opts);
  assert.equal(certified.recommendation, "Certified");
});

test("Company name matching does not let a different company through on one generic word", () => {
  assert.equal(companyNamesMatch("Sunrise Bee Farm", "SUNRISE BEE FARM"), true);
  assert.equal(companyNamesMatch("Example Foods Ltd", "EXAMPLE FOODS LTD"), true);
  assert.equal(companyNamesMatch("Sunrise Bee Farm", "Sunrise Deals Ltd"), false);
  assert.equal(companyNamesMatch("Atlas Grove Press", "Atlas Trading Ltd"), false);
});

// ------------------------------------------------------- v0.8-verify: labs

test("Lab registry starts empty, and a lab attestation must be signed by the registered lab key", async () => {
  const { ethers } = await import("ethers");
  const labs = await import("../verification/labs.mjs");
  assert.deepEqual(labs.listLabs(), []);
  const wallet = ethers.Wallet.createRandom();
  const maker = ethers.Wallet.createRandom().address;
  const unsigned = labs.verifyLabAttestation({ labId: "example-lab", makerAddress: maker, signature: "0x" + "00".repeat(65) });
  assert.equal(unsigned.valid, false);
  assert.match(unsigned.reason, /not in the TrueOrigin lab registry/);
  labs.registerLab({
    id: "example-lab",
    name: "Example Food Lab",
    country: "GB",
    accreditationBody: "UKAS",
    accreditationNumber: "0000",
    publicKey: wallet.address,
  });
  assert.equal(labs.listLabs().length, 1);
  const message = labs.attestationMessage({ makerAddress: maker, labId: "example-lab" });
  const signature = await wallet.signMessage(message);
  const good = labs.verifyLabAttestation({ labId: "example-lab", makerAddress: maker, signature });
  assert.equal(good.valid, true);
  assert.equal(good.labName, "Example Food Lab");
  // A signature for a different maker does not verify for this one.
  const otherMaker = ethers.Wallet.createRandom().address;
  const wrongMaker = labs.verifyLabAttestation({ labId: "example-lab", makerAddress: otherMaker, signature });
  assert.equal(wrongMaker.valid, false);
  // A signature from a different key does not verify either.
  const otherWallet = ethers.Wallet.createRandom();
  const wrongKey = labs.verifyLabAttestation({
    labId: "example-lab",
    makerAddress: maker,
    signature: await otherWallet.signMessage(message),
  });
  assert.equal(wrongKey.valid, false);
  // A duplicate lab id is rejected.
  assert.throws(() => labs.registerLab({
    id: "example-lab", name: "Copy", country: "GB",
    accreditationBody: "UKAS", accreditationNumber: "0001", publicKey: wallet.address,
  }), /already in the registry/);
});

test("runAllChecks with a verified lab object gives Certified, an unverified one does not", async () => {
  const base = {
    companyName: "Example Foods Ltd",
    country: "GB",
    gtin: "01234567800011",
    gs1CompanyPrefix: "12345678",
    businessNumber: "12345678",
    domain: "examplefoods.co.uk",
    email: "hello@examplefoods.co.uk",
    domainToken: "TO-EXAMPLE-1234",
    brand: "Example Foods",
  };
  const opts = {
    gs1Lookup: async () => ({ found: true, companyName: "Example Foods Ltd", gs1CompanyPrefix: "12345678" }),
    registryLookup: async () => ({
      company_number: "12345678", company_name: "EXAMPLE FOODS LTD",
      company_status: "active", type: "ltd", date_of_creation: "2019-04-02",
    }),
    trademarkResults: [{ mark: "Example Foods", owner: "Example Foods Ltd", status: "Registered", jurisdictions: ["GB"] }],
    txtRecords: ['"trueorigin-verify=TO-EXAMPLE-1234"'],
  };
  const unverified = await runAllChecks({ ...base, labAttestation: { verified: false, labId: "example-lab", reason: "No signature." } }, opts);
  assert.equal(unverified.recommendation, "Verified");
  const verified = await runAllChecks({ ...base, labAttestation: { verified: true, labId: "example-lab", labName: "Example Food Lab", reason: "Signed." } }, opts);
  assert.equal(verified.recommendation, "Certified");
});

// ------------------------------------------------- v0.8-verify: free fallback

test("Free fallback GTIN is deterministic, valid, and in the restricted circulation range", async () => {
  const { generateFallbackGtin, checkFallback, runFallbackChecks } = await import("../verification/checks.mjs");
  const input = { companyName: "Small Farm Co", businessNumber: "RC123456", country: "NG" };
  const gtin = generateFallbackGtin(input);
  assert.equal(gtin.length, 14);
  assert.equal(gtin.startsWith("02"), true);
  assert.equal(validateGtin(gtin), true);
  assert.equal(generateFallbackGtin(input), gtin);
  assert.notEqual(generateFallbackGtin({ ...input, companyName: "Other Farm Co" }), gtin);
  const pass = checkFallback({ ...input, gtin });
  assert.equal(pass.result, "pass");
  assert.equal(pass.details.path, "trueorigin-free-id");
  const wrong = checkFallback({ ...input, gtin: "09506000134352" });
  assert.equal(wrong.result, "fail");
});

test("runAllChecks gives Verified for a Brazilian maker through BrasilAPI, and for a US public company through EDGAR", async () => {
  const fetchBr = fixtureFetch({
    "brasilapi.com.br": { status: 200, body: { cnpj: "33000167000101", razao_social: "PETROLEO BRASILEIRO S A PETROBRAS", descricao_situacao_cadastral: "ATIVA" } },
  });
  const br = await runAllChecks({
    companyName: "Petroleo Brasileiro S A Petrobras",
    country: "BR",
    gtin: "01234567800011",
    gs1CompanyPrefix: "12345678",
    businessNumber: "33000167000101",
    domain: "petrobras.example",
    email: "hello@petrobras.example",
    domainToken: "TO-PETRO-1",
    brand: "Petrobras",
  }, {
    gs1Lookup: async () => ({ found: true, companyName: "Petroleo Brasileiro S A Petrobras", gs1CompanyPrefix: "12345678" }),
    fetch: fetchBr,
    trademarkResults: [{ mark: "Petrobras", owner: "Petroleo Brasileiro S A Petrobras", status: "Registered", jurisdictions: ["BR"] }],
    txtRecords: ['"trueorigin-verify=TO-PETRO-1"'],
  });
  assert.equal(br.checks.find((c) => c.check === "registry").result, "pass");
  assert.equal(br.recommendation, "Verified");

  const fetchUs = fixtureFetch({
    "data.sec.gov": { status: 200, body: { cik: "0000320193", name: "Apple Inc.", tickers: ["AAPL"], entityType: "operating" } },
  });
  const us = await runAllChecks({
    companyName: "Apple Inc.",
    country: "US",
    gtin: "01234567800011",
    gs1CompanyPrefix: "12345678",
    businessNumber: "320193",
    domain: "apple.example",
    email: "hello@apple.example",
    domainToken: "TO-APPLE-1",
    brand: "Apple",
  }, {
    gs1Lookup: async () => ({ found: true, companyName: "Apple Inc.", gs1CompanyPrefix: "12345678" }),
    fetch: fetchUs,
    trademarkResults: [{ mark: "Apple", owner: "Apple Inc.", status: "Registered", jurisdictions: ["US"] }],
    txtRecords: ['"trueorigin-verify=TO-APPLE-1"'],
  });
  assert.equal(us.checks.find((c) => c.check === "registry").result, "pass");
  assert.equal(us.recommendation, "Verified");
});

test("runFallbackChecks gives Verified without GS1, and says so in the path", async () => {
  const { generateFallbackGtin, runFallbackChecks } = await import("../verification/checks.mjs");
  const gtin = generateFallbackGtin({ companyName: "Small Farm Co", businessNumber: "RC123456", country: "NG" });
  const result = await runFallbackChecks({
    companyName: "Small Farm Co",
    businessNumber: "RC123456",
    country: "NG",
    gtin,
    domain: "smallfarm.example",
    email: "hello@smallfarm.example",
    domainToken: "TO-SMALL-1",
    brand: "Small Farm",
  }, {
    registryLookup: async () => ({ name: "SMALL FARM CO", status: "Active" }),
    trademarkResults: [{ mark: "Small Farm", owner: "Small Farm Co", status: "Registered", jurisdictions: ["NG"] }],
    txtRecords: ['"trueorigin-verify=TO-SMALL-1"'],
  });
  assert.equal(result.verificationPath, "trueorigin-free-id");
  assert.equal(result.recommendation, "Verified");
  assert.equal(result.checks.find((c) => c.check === "fallback").result, "pass");
  assert.deepEqual(result.checks.map((c) => c.result), ["pass", "pass", "pass", "pass"]);
});
