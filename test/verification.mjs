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
} from "../verification/checks.mjs";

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
  assert.equal(result.source, "https://search.cac.gov.ng/home");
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
