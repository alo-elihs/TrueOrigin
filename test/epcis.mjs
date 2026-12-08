// TrueOrigin v0.8 EPCIS 2.0 export tests. No network, no wallet, no gas.
// Run: npm test (also runs test/test.mjs and test/config.mjs)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildEpcisDocument,
  validateEpcisDocument,
  coarsenScanPlace,
  sgtinUrn,
  toEventTime,
} from "../core/epcis.js";

const examples = JSON.parse(
  readFileSync(new URL("../data/examples.json", import.meta.url), "utf8")
);
const honey = examples.products[0];
const olive = examples.products[1];

test("honey export is an EPCIS 2.0 document with one birth event plus one event per journey step", () => {
  const doc = buildEpcisDocument(honey, { creationDate: "2026-12-08T13:00:00.000Z" });
  assert.equal(doc.type, "EPCISDocument");
  assert.equal(doc.schemaVersion, "2.0");
  assert.deepEqual(doc["@context"], [
    "https://ref.gs1.org/standards/epcis/epcis-context.jsonld",
  ]);
  assert.equal(doc.creationDate, "2026-12-08T13:00:00.000Z");
  // 1 birth event + 5 journey events from the fixture.
  assert.equal(doc.epcisBody.eventList.length, 6);
  assert.deepEqual(validateEpcisDocument(doc), []);
});

test("birth event commissions the batch with all serials as SGTINs", () => {
  const doc = buildEpcisDocument(honey);
  const birth = doc.epcisBody.eventList[0];
  assert.equal(birth.type, "ObjectEvent");
  assert.equal(birth.action, "ADD");
  assert.equal(birth.bizStep, "urn:epcglobal:cbv:bizstep:commissioning");
  assert.equal(birth.epcList.length, 3);
  assert.equal(birth.epcList[0], "urn:epc:id:sgtin:0950600.0134352.HON2026A001");
  assert.equal(birth.eventTime, "2026-11-20T00:00:00.000Z");
  assert.equal(birth.eventTimeZoneOffset, "+00:00");
  assert.equal(birth.trueOriginBatch, "HON2026A");
});

test("journey events keep the original wording and map to CBV bizSteps", () => {
  const doc = buildEpcisDocument(honey);
  const steps = doc.epcisBody.eventList.slice(1).map((e) => e.bizStep);
  assert.deepEqual(steps, [
    "urn:epcglobal:cbv:bizstep:producing",
    "urn:epcglobal:cbv:bizstep:packing",
    "urn:epcglobal:cbv:bizstep:shipping",
    "urn:epcglobal:cbv:bizstep:shipping",
    "urn:epcglobal:cbv:bizstep:retail_selling",
  ]);
  assert.equal(doc.epcisBody.eventList[1].trueOriginWhat, "Harvest");
  assert.equal(doc.epcisBody.eventList[1].type, "ObjectEvent");
  assert.equal(doc.epcisBody.eventList[3].type, "TransactionEvent");
  assert.equal(doc.epcisBody.eventList[3].trueOriginWhat, "Shipment");
  // Every journey event covers the whole batch.
  for (const ev of doc.epcisBody.eventList) {
    assert.equal(ev.epcList.length, 3);
    assert.equal(ev.action === "ADD" || ev.action === "OBSERVE", true);
  }
});

test("olive oil export works too, with its own GTIN and serials", () => {
  const doc = buildEpcisDocument(olive);
  assert.equal(doc.epcisBody.eventList[0].epcList[0].startsWith("urn:epc:id:sgtin:0950600.0134369."), true);
  assert.deepEqual(validateEpcisDocument(doc), []);
});

test("no invented SGLN: events carry no readPoint or bizLocation", () => {
  const doc = buildEpcisDocument(honey);
  for (const ev of doc.epcisBody.eventList) {
    assert.equal("readPoint" in ev, false);
    assert.equal("bizLocation" in ev, false);
    assert.equal(typeof ev.trueOriginPlace, "string");
  }
});

test("sgtinUrn rejects a bad GTIN and a missing serial", () => {
  assert.throws(() => sgtinUrn("0950600013435", "HON2026A001"));
  assert.throws(() => sgtinUrn("0950600013435A", "HON2026A001"));
  assert.throws(() => sgtinUrn("09506000134352", ""));
  assert.equal(sgtinUrn("09506000134352", "HON2026A001"), "urn:epc:id:sgtin:0950600.0134352.HON2026A001");
});

test("buildEpcisDocument rejects a bad GTIN, no serials, and no product", () => {
  assert.throws(() => buildEpcisDocument({ ...honey, gtin: "123" }));
  assert.throws(() => buildEpcisDocument({ ...honey, serials: [] }));
  assert.throws(() => buildEpcisDocument(null));
});

test("scan place is coarsened to a country, never free text", () => {
  assert.equal(coarsenScanPlace("Paris, France"), "France");
  assert.equal(coarsenScanPlace("Ilorin, Nigeria"), "Nigeria");
  assert.equal(coarsenScanPlace("12 High Street, Lagos, Nigeria"), "Nigeria");
  assert.equal(coarsenScanPlace("London Market Store"), "Unknown region");
  assert.equal(coarsenScanPlace(""), "Unknown region");
  assert.equal(coarsenScanPlace(null), "Unknown region");
  assert.equal(coarsenScanPlace("  "), "Unknown region");
});

test("event times parse the fixture date shapes to ISO UTC", () => {
  assert.equal(toEventTime("18 Nov 2026"), "2026-11-18T00:00:00.000Z");
  assert.equal(toEventTime("1 Dec 2026T11:02:00Z"), "2026-12-01T11:02:00.000Z");
  assert.equal(toEventTime("not a date"), null);
  assert.equal(toEventTime(""), null);
});

test("validateEpcisDocument flags a wrong type, a wrong version, and an empty event list", () => {
  const doc = buildEpcisDocument(honey);
  const wrongType = { ...doc, type: "SomethingElse" };
  assert.ok(validateEpcisDocument(wrongType).some((e) => e.includes("type")));
  const wrongVersion = { ...doc, schemaVersion: "1.2" };
  assert.ok(validateEpcisDocument(wrongVersion).some((e) => e.includes("schemaVersion")));
  const empty = { ...doc, epcisBody: { eventList: [] } };
  assert.ok(validateEpcisDocument(empty).some((e) => e.includes("eventList")));
  const noTime = JSON.parse(JSON.stringify(doc));
  delete noTime.epcisBody.eventList[0].eventTime;
  assert.ok(validateEpcisDocument(noTime).some((e) => e.includes("eventTime")));
  assert.deepEqual(validateEpcisDocument(null), ["document is not an object"]);
});
