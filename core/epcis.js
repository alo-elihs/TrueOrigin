// TrueOrigin EPCIS 2.0 export, v0.8.
//
// Builds a GS1 EPCIS 2.0 JSON document for one product batch from the
// off chain producer record (the shape in data/examples.json). This is
// an OFF CHAIN export: it is a file a producer hands to a buyer, a
// retailer, or a regulator. Nothing in this file writes to the chain,
// and it must never be used to put free text on chain.
//
// What is real here, and what is not:
// - The EPCIS document shape is real: EPCISDocument, schemaVersion
//   2.0, eventList of ObjectEvent / TransactionEvent entries, epcList
//   as SGTIN URNs, eventTime as ISO 8601, bizStep and disposition as
//   CBV 2.0 URNs. See https://ref.gs1.org/standards/epcis/
// - The SGTIN split is an assumption, documented on sgtinUrn(): the
//   first 7 digits of the 14 digit GTIN are treated as the GS1 company
//   prefix and the next 7 as the item reference. A real deployment
//   must use the maker's registered GS1 company prefix, not this split.
// - No SGLN is invented. EPCIS readPoint / bizLocation need a real
//   Global Location Number. Until a maker supplies real GLNs, events
//   carry no readPoint or bizLocation, and the human place text from
//   the producer record is kept in the "trueOriginPlace" extension
//   field only, so a reader can see it without mistaking it for a GLN.
// - The EU Digital Product Passport does NOT apply to food. ESPR
//   Regulation (EU) 2024/1781, Article 1(2), excludes food and feed,
//   so no DPP is mandated for honey, olive oil, or any other food.
//   This export is a voluntary, standards shaped journey record. It
//   is not ESPR compliance, and must never be described as such.
//
// Scan place rule, enforced by convention until a contract change can
// enforce it on chain: coarsenScanPlace() is the only place value
// that may ever be passed to recordScan() or addEvent() on chain.
// The v0.4 contract accepts a free text string, so callers must not
// pass raw shopper input. A scan place on chain is a coarse region
// (a country, or "Unknown region"), never a street, a shop name, a
// free text note, or anything that identifies a person.

export const EPCIS_SCHEMA_VERSION = "2.0";
export const EPCIS_CONTEXT =
  "https://ref.gs1.org/standards/epcis/epcis-context.jsonld";

// CBV 2.0 business steps. Unknown journey wording falls back to
// "observing" so the document never claims a step it cannot name.
// The original wording is kept in the "trueOriginWhat" extension.
const BIZ_STEP_BY_WHAT = {
  harvest: "urn:epcglobal:cbv:bizstep:producing",
  pressing: "urn:epcglobal:cbv:bizstep:producing",
  packing: "urn:epcglobal:cbv:bizstep:packing",
  bottling: "urn:epcglobal:cbv:bizstep:packing",
  shipment: "urn:epcglobal:cbv:bizstep:shipping",
  export: "urn:epcglobal:cbv:bizstep:shipping",
  retail: "urn:epcglobal:cbv:bizstep:retail_selling",
};

function bizStepFor(what) {
  const key = String(what || "").trim().toLowerCase();
  return BIZ_STEP_BY_WHAT[key] || "urn:epcglobal:cbv:bizstep:observing";
}

// SGTIN URN from a 14 digit GTIN and a serial.
// Assumption, see the header: company prefix is the first 7 digits
// of the GTIN, item reference is the next 7. The GTIN check digit is
// not part of the SGTIN item reference under this split.
export function sgtinUrn(gtin, serial) {
  if (!/^[0-9]{14}$/.test(String(gtin || ""))) {
    throw new Error("sgtinUrn needs a 14 digit GTIN, got: " + gtin);
  }
  if (!serial) throw new Error("sgtinUrn needs a serial");
  const companyPrefix = String(gtin).slice(0, 7);
  const itemReference = String(gtin).slice(7, 14);
  return `urn:epc:id:sgtin:${companyPrefix}.${itemReference}.${serial}`;
}

// Coarse region only, for anything that goes on chain or into a
// shared log. "Paris, France" -> "France". "Ilorin, Nigeria" ->
// "Nigeria". Anything with no comma, or empty input, ->
// "Unknown region". Never returns a street, a shop, or free text.
export function coarsenScanPlace(place) {
  const text = String(place || "").trim();
  if (!text) return "Unknown region";
  const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return "Unknown region";
  return parts[parts.length - 1];
}

// "18 Nov 2026" or "1 Dec 2026T11:02:00Z" -> ISO 8601 UTC.
// Returns null when the date cannot be parsed.
export function toEventTime(when) {
  if (!when) return null;
  const months = {
    Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
  };
  // Exact "18 Nov 2026" shape first: new Date() parses it, but it
  // also mangles the "1 Dec 2026T11:02:00Z" shape, dropping the time,
  // so the plain date shape must be matched exactly, not loosely.
  const m = String(when).match(/^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/);
  if (m && months[m[2]] !== undefined) {
    return new Date(Date.UTC(Number(m[3]), months[m[2]], Number(m[1]))).toISOString();
  }
  const direct = new Date(when);
  if (!Number.isNaN(direct.getTime())) return direct.toISOString();
  // "1 Dec 2026T11:02:00Z": Node rejects this outright, so rebuild
  // it as ISO from its parts and parse that instead.
  const m2 = String(when).match(/^(\d{1,2}) ([A-Za-z]{3}) (\d{4})(.*)$/);
  if (m2 && months[m2[2]] !== undefined) {
    const iso =
      `${m2[3]}-${String(months[m2[2]] + 1).padStart(2, "0")}-${m2[1].padStart(2, "0")}${m2[4]}`;
    const rebuilt = new Date(iso);
    if (!Number.isNaN(rebuilt.getTime())) return rebuilt.toISOString();
  }
  return null;
}

function eventTimeZoneOffset(iso) {
  return iso ? "+00:00" : null;
}

// Build an EPCIS 2.0 document for one product record.
// product: one entry from data/examples.json (name, maker,
// makerLocation, gtin, batch, produced, expiry, serials[], events[]).
// options: { creationDate } (ISO string, defaults to now).
export function buildEpcisDocument(product, options = {}) {
  if (!product || typeof product !== "object") {
    throw new Error("buildEpcisDocument needs a product record");
  }
  if (!/^[0-9]{14}$/.test(String(product.gtin || ""))) {
    throw new Error("buildEpcisDocument needs a 14 digit GTIN, got: " + product.gtin);
  }
  const serials = (product.serials || []).map((s) =>
    typeof s === "string" ? s : s.serial
  ).filter(Boolean);
  if (!serials.length) {
    throw new Error("buildEpcisDocument needs at least one serial");
  }
  const epcList = serials.map((serial) => sgtinUrn(product.gtin, serial));
  const producedTime = toEventTime(product.produced);

  const eventList = [];

  // Birth / commissioning: one ADD event for the whole batch.
  eventList.push({
    type: "ObjectEvent",
    eventTime: producedTime,
    eventTimeZoneOffset: eventTimeZoneOffset(producedTime),
    epcList,
    action: "ADD",
    bizStep: "urn:epcglobal:cbv:bizstep:commissioning",
    disposition: "urn:epcglobal:cbv:disp:in_progress",
    trueOriginWhat: "Birth",
    trueOriginPlace: product.makerLocation || "Unknown region",
    trueOriginBatch: product.batch || "",
    trueOriginProduct: product.name || "",
    trueOriginMaker: product.maker || "",
  });

  // Journey events, one per producer event, each covering the batch.
  for (const ev of product.events || []) {
    const eventTime = toEventTime(ev.when);
    eventList.push({
      type: ev.type === "TransactionEvent" ? "TransactionEvent" : "ObjectEvent",
      eventTime,
      eventTimeZoneOffset: eventTimeZoneOffset(eventTime),
      epcList,
      action: "OBSERVE",
      bizStep: bizStepFor(ev.what),
      disposition: "urn:epcglobal:cbv:disp:in_progress",
      trueOriginWhat: ev.what || "",
      trueOriginPlace: ev.where || "Unknown region",
      trueOriginHow: ev.how || "",
      trueOriginWhy: ev.why || "",
    });
  }

  return {
    "@context": [EPCIS_CONTEXT],
    type: "EPCISDocument",
    schemaVersion: EPCIS_SCHEMA_VERSION,
    creationDate: options.creationDate || new Date().toISOString(),
    epcisBody: { eventList },
  };
}

// Minimal structural check. Returns a list of error strings, empty
// when the document looks like EPCIS 2.0. This is not a full GS1
// validator: it checks shape, not CBV vocabulary membership.
export function validateEpcisDocument(doc) {
  const errors = [];
  if (!doc || typeof doc !== "object") return ["document is not an object"];
  if (doc.type !== "EPCISDocument") errors.push("type must be EPCISDocument");
  if (doc.schemaVersion !== "2.0") errors.push("schemaVersion must be 2.0");
  if (!Array.isArray(doc["@context"]) || !doc["@context"].length) {
    errors.push("@context must be a non empty array");
  }
  const events = doc.epcisBody && doc.epcisBody.eventList;
  if (!Array.isArray(events) || !events.length) {
    errors.push("epcisBody.eventList must be a non empty array");
    return errors;
  }
  events.forEach((ev, i) => {
    if (!ev.type) errors.push(`event ${i}: missing type`);
    if (!ev.eventTime) errors.push(`event ${i}: missing eventTime`);
    if (!Array.isArray(ev.epcList) || !ev.epcList.length) {
      errors.push(`event ${i}: epcList must be a non empty array`);
    }
    if (!ev.bizStep) errors.push(`event ${i}: missing bizStep`);
    if (!ev.action) errors.push(`event ${i}: missing action`);
  });
  return errors;
}
