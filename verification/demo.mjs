// TrueOrigin v0.7 demo: run the automatic checks against the two demo
// makers, Sunrise Bee Farm and Atlas Grove Press, using only public
// data, plus a fixture maker that shows the passing path.
//
// Run: node verification/demo.mjs
// No key, no paid service, no live API call that needs a key. The live
// lookups are not run here, because Verified by GS1 and the CAC public
// search are web searches with no public API, and Companies House needs
// a free key. The demo shows exactly which checks pass on their own and
// which need a human.
//
// Honest note: the two demo makers are fictional sample makers from
// data/examples.json. They have no real business number, no real
// domain, and no GS1 licence on file, so they cannot be auto verified.
// That is the correct outcome. A real maker supplies all three, and
// the fixture maker below shows what happens then.

import { runAllChecks, validateGtin } from "./checks.mjs";

const DEMO_MAKERS = [
  {
    companyName: "Sunrise Bee Farm",
    country: "NG",
    gtin: "09506000134352",
    businessNumber: null,
    domain: null,
    email: null,
    gs1CompanyPrefix: null,
    domainToken: null,
  },
  {
    companyName: "Atlas Grove Press",
    country: "MA",
    gtin: "09506000134369",
    businessNumber: null,
    domain: null,
    email: null,
    gs1CompanyPrefix: null,
    domainToken: null,
  },
];

// A fixture maker, not a real company, with every piece of evidence
// supplied as a fixture, so the passing path can be shown without
// claiming a real company is verified. GTIN 01234567800011 has a valid
// check digit and starts with indicator 0 plus prefix 12345678.
const FIXTURE_MAKER = {
  makerAddress: "0x0000000000000000000000000000000000000001",
  companyName: "Example Foods Ltd",
  country: "GB",
  gtin: "01234567800011",
  gs1CompanyPrefix: "12345678",
  businessNumber: "12345678",
  domain: "examplefoods.co.uk",
  email: "hello@examplefoods.co.uk",
  domainToken: "TO-EXAMPLE-1234",
  brand: "Example Foods",
  labAttestation: false,
};

const FIXTURE_LOOKUPS = {
  gs1Lookup: async () => ({ found: true, companyName: "Example Foods Ltd", gs1CompanyPrefix: "12345678" }),
  registryLookup: async () => ({
    company_number: "12345678",
    company_name: "EXAMPLE FOODS LTD",
    company_status: "active",
    type: "ltd",
    date_of_creation: "2019-04-02",
  }),
  trademarkResults: [
    { mark: "Example Foods", owner: "Example Foods Ltd", status: "Registered", jurisdictions: ["GB"] },
  ],
};

function printResult(title, result) {
  console.log(`\n${title}`);
  console.log(`  GTIN check digit valid: ${validateGtin(result.checks[0].details.gtin || "")}`);
  for (const c of result.checks) {
    console.log(`  [${c.result.toUpperCase()}] ${c.check}: ${c.reason}`);
    console.log(`        source: ${c.source}`);
  }
  console.log(`  Recommendation: ${result.recommendation}`);
  console.log(`  Human review required: ${result.humanReviewRequired ? "yes" : "no"}`);
}

for (const maker of DEMO_MAKERS) {
  const result = await runAllChecks(maker);
  printResult(`${maker.companyName} (${maker.country}, GTIN ${maker.gtin})`, result);
}

const fixture = await runAllChecks(FIXTURE_MAKER, {
  ...FIXTURE_LOOKUPS,
  txtRecords: ['"trueorigin-verify=TO-EXAMPLE-1234"'],
});
printResult("Fixture maker Example Foods Ltd (all evidence supplied as fixtures, not a real company)", fixture);

const certified = await runAllChecks({ ...FIXTURE_MAKER, labAttestation: true }, {
  ...FIXTURE_LOOKUPS,
  txtRecords: ['"trueorigin-verify=TO-EXAMPLE-1234"'],
});
printResult("Same fixture maker, with a lab attestation on file", certified);
