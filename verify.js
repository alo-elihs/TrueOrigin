/* TrueOrigin verify logic. Demo data plus local scan log. */
(function (global) {
  "use strict";

  var DEMO = {
    products: [
      {
        name: "Wildflower Honey 500g",
        maker: "Sunrise Bee Farm",
        makerLocation: "Ilorin, Nigeria",
        batch: "HON2026A",
        gtin: "09506000134352",
        produced: "20 Nov 2026",
        expiry: "20 Nov 2028",
        labResult: "Passed. Moisture 17.2 percent. No added sugar found.",
        certificates: ["Organic certificate ORG 4412, signed by GreenCert Labs", "Food safety certificate FS 8810, signed by State Food Lab"],
        events: [
          { when: "18 Nov 2026", what: "Harvest", where: "Sunrise Bee Farm, Ilorin", how: "Beekeeper record, signed" },
          { when: "20 Nov 2026", what: "Packing", where: "Sunrise Bee Farm, Ilorin", how: "Batch HON2026A, 500g jars" },
          { when: "25 Nov 2026", what: "Shipment", where: "Ilorin to Lagos port", how: "Carrier scan, signed" },
          { when: "28 Nov 2026", what: "Export", where: "Lagos port to London", how: "Export scan, signed" },
          { when: "1 Dec 2026", what: "Retail", where: "London Market Store", how: "Shop scan, signed" }
        ],
        serials: {
          HON2026A001: { status: "unused", concealedUsed: false, deactivated: false, scans: [] },
          HON2026A002: { status: "scannedBefore", concealedUsed: false, deactivated: false, scans: [{ at: "2 Dec 2026, 09:14 UTC", place: "Paris, France", kind: "scan" }, { at: "5 Dec 2026, 16:40 UTC", place: "London, United Kingdom", kind: "scan" }] },
          HON2026A003: { status: "concealedUsed", concealedUsed: true, deactivated: false, scans: [{ at: "1 Dec 2026, 11:02 UTC", place: "New York, United States", kind: "concealed check" }] }
        }
      },
      {
        name: "Cold Pressed Olive Oil 750ml",
        maker: "Atlas Grove Press",
        makerLocation: "Meknes, Morocco",
        batch: "OLV2026B",
        gtin: "09506000134369",
        produced: "15 Oct 2026",
        expiry: "15 Oct 2027",
        labResult: "Passed. Acidity 0.4 percent. Extra virgin grade confirmed.",
        certificates: ["Extra virgin certificate EV 2290, signed by Atlas Lab", "Origin certificate OR 7715, signed by Regional Growers Council"],
        events: [
          { when: "15 Oct 2026", what: "Pressing", where: "Atlas Grove Press, Meknes", how: "Cold press, batch OLV2026B" },
          { when: "18 Oct 2026", what: "Bottling", where: "Atlas Grove Press, Meknes", how: "750ml bottles, serial labels printed" },
          { when: "2 Nov 2026", what: "Export", where: "Meknes to Casablanca port", how: "Export scan, signed" }
        ],
        serials: {
          OLV2026B001: { status: "unused", concealedUsed: false, deactivated: false, scans: [] },
          OLV2026B002: { status: "deactivated", concealedUsed: false, deactivated: true, deactivatedReason: "Recall. Batch OLV2026B002 flagged after a label fault. Do not sell.", scans: [{ at: "28 Nov 2026, 08:30 UTC", place: "Casablanca, Morocco", kind: "scan" }] }
        }
      }
    ]
  };

  function findProduct(serial) {
    var i = 0;
    var key = "";
    for (i = 0; i < DEMO.products.length; i++) {
      var p = DEMO.products[i];
      for (key in p.serials) {
        if (key === serial) { return { product: p, info: p.serials[key] }; }
      }
    }
    return null;
  }

  function loadExamples() {
    if (typeof fetch === "function") {
      return fetch("data/examples.json").then(function (r) { return r.json(); }).catch(function () { return DEMO; });
    }
    return Promise.resolve(DEMO);
  }

  function verdictFor(serial, place) {
    var found = findProduct(serial);
    var ledger = (global.TrueOriginLedger) ? global.TrueOriginLedger.load() : { records: {}, scans: {}, chain: [] };
    var localScans = ledger.scans[serial] || [];
    if (!found) {
      return { level: "red", title: "Not found", detail: "This serial is not in the demo records. In a real system this would mean no verified maker registered it. Do not trust it.", product: null, scans: localScans, signatureOk: false };
    }
    var product = found.product;
    var info = found.info;
    var allScans = info.scans.concat(localScans);
    if (info.deactivated) {
      return { level: "red", title: "Deactivated", detail: info.deactivatedReason || "This serial was deactivated. Do not use this product.", product: product, scans: allScans, signatureOk: true };
    }
    if (info.concealedUsed) {
      return { level: "red", title: "Already used", detail: "The concealed single use code for this unit was already checked. A genuine unopened pack would show Green on first check. This one has been used before.", product: product, scans: allScans, signatureOk: true };
    }
    if (allScans.length > 0) {
      var places = [];
      var i = 0;
      for (i = 0; i < allScans.length; i++) { if (places.indexOf(allScans[i].place) < 0) { places.push(allScans[i].place); } }
      var detail = "This code has been scanned " + allScans.length + (allScans.length === 1 ? " time" : " times") + " before. First scan was in " + allScans[0].place + " on " + allScans[0].at + ".";
      if (places.length > 1) { detail += " It has been seen in more than one place, which is a warning sign for a copied code."; }
      if (place && places.indexOf(place) < 0) { detail += " You are scanning from a new place."; }
      return { level: "amber", title: "Scanned before", detail: detail, product: product, scans: allScans, signatureOk: true };
    }
    return { level: "green", title: "Authentic, first use", detail: "Signatures check out, the concealed code has not been used, and this serial has not been scanned before in the demo records.", product: product, scans: allScans, signatureOk: true };
  }

  function recordScan(serial, place) {
    if (global.TrueOriginLedger) {
      var data = global.TrueOriginLedger.load();
      global.TrueOriginLedger.addScan(data, serial, place || "Your location", "scan");
    }
  }

  global.TrueOriginVerify = {
    demo: DEMO,
    findProduct: findProduct,
    loadExamples: loadExamples,
    verdictFor: verdictFor,
    recordScan: recordScan
  };
})(typeof window !== "undefined" ? window : globalThis);
