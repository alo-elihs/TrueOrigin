/* TrueOrigin verify logic. Chain first, demo fallback.
   v0.2 reads the live ProductRegistry on Polygon Amoy, then falls back
   to the local demo data when a serial is not on chain, when the chain
   cannot be reached, or when no GTIN is available for the lookup.
   Reads are free view calls. No wallet, no private key, no gas.
   The private key in .env is never used here. */
(function (global) {
  "use strict";

  /* Live contract, Polygon Amoy. Source of truth for the address is
     deployments/amoy.json. Do not change the address here without
     updating that file and docs/BLOCKCHAIN.md as well. */
  var CHAIN = {
    name: "Polygon Amoy",
    chainId: 80002,
    address: "0xf85a2cd23950A0E6aedf310Ffb88cbf9110966b5",
    explorer: "https://amoy.polygonscan.com",
    rpcs: [
      "https://polygon-amoy-bor-rpc.publicnode.com",
      "https://rpc-amoy.polygon.technology"
    ],
    /* Minimal ABI: only the view functions the scan page calls.
       The full ABI is in build/ProductRegistry.json. */
    abi: [
      "function verifyProduct(string gtin, string serial, bytes32 expectedHash) view returns (bool exists, bool hashMatches, address signer, bool signatureOk, bool deactivated, bool concealedUsed, uint256 scanCount)",
      "function getProduct(string gtin, string serial) view returns (tuple(string gtin, string serial, bytes32 serialHash, bytes32 productHash, address maker, string batch, uint64 expiry, uint64 registeredAt, bool deactivated, string deactivatedReason, bool concealedUsed, uint256 scanCount, bytes signature, address signer))",
      "function getEvents(string gtin, string serial) view returns (tuple(string eventType, string what, string location, string whenText, string how, uint64 recordedAt, address recorder)[])",
      "function isSerialUsed(string gtin, string serial) view returns (bool exists, uint256 scanCount, bool concealedUsed)"
    ]
  };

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

  /* Canonical birth record, exactly as scripts/canonical.mjs builds it.
     Same key order, same field names, so the keccak256 hash here equals
     the productHash stored on chain at registration. */
  function canonicalBirthJson(product, serial) {
    return JSON.stringify({
      gtin: product.gtin,
      serial: serial,
      product: product.name,
      maker: product.maker,
      makerLocation: product.makerLocation,
      batch: product.batch,
      produced: product.produced,
      expiry: product.expiry,
      labResult: product.labResult,
      certificates: product.certificates
    });
  }

  function getEthers() {
    if (global.ethers) { return global.ethers; }
    if (typeof window !== "undefined" && window.ethers) { return window.ethers; }
    return null;
  }

  function withTimeout(promise, ms, label) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error(label + " timed out after " + ms + " ms")); }, ms);
      })
    ]);
  }

  /* Connect to the Amoy contract, trying each public RPC in order.
     Returns { provider, contract, rpc }. Throws when no RPC answers
     or when the RPC is on the wrong chain. Reads only, no wallet. */
  function connectChain(ethersLib) {
    var tried = [];
    var attempt = Promise.resolve();
    var i = 0;
    function next() {
      if (i >= CHAIN.rpcs.length) {
        return Promise.reject(new Error("No Amoy RPC answered. Tried: " + tried.join(", ")));
      }
      var rpc = CHAIN.rpcs[i];
      i += 1;
      tried.push(rpc);
      var provider;
      try {
        provider = new ethersLib.JsonRpcProvider(rpc);
      } catch (e) {
        return next();
      }
      return withTimeout(provider.getNetwork(), 10000, "RPC " + rpc).then(function (network) {
        if (String(network.chainId) !== String(CHAIN.chainId)) {
          throw new Error("RPC " + rpc + " is on chain " + network.chainId + ", expected " + CHAIN.chainId);
        }
        var contract = new ethersLib.Contract(CHAIN.address, CHAIN.abi, provider);
        return { provider: provider, contract: contract, rpc: rpc };
      }).catch(function () { return next(); });
    }
    return attempt.then(next);
  }

  function chainVerdict(level, title, detail, product, chain, checksum, gtin, serial, signatureOk) {
    return {
      level: level,
      title: title,
      detail: detail,
      product: product,
      scans: [],
      signatureOk: signatureOk,
      source: "chain",
      chainAvailable: true,
      chainError: null,
      chainNotice: null,
      chain: chain,
      checksum: checksum,
      gtin: gtin,
      serial: serial
    };
  }

  /* Chain first verdict. Order of checks:
     1. Wallet style serial checksum, local, before any chain call.
     2. GTIN, from the input or from the demo data for this serial.
     3. Chain, isSerialUsed, then getProduct, getEvents, verifyProduct.
     Any step that cannot be done falls back to the demo verdict, with
     a plain note saying why, never failing silently. */
  async function verdictOnChain(serial, gtin, place) {
    serial = String(serial || "").trim().toUpperCase();
    var checksum = null;
    if (global.TrueOriginIdentity && global.TrueOriginIdentity.parseSerial) {
      try { checksum = await global.TrueOriginIdentity.parseSerial(serial); } catch (e) { checksum = null; }
    }
    if (checksum && checksum.format === "wallet" && checksum.checksumValid === false) {
      return {
        level: "red",
        title: "Checksum does not match",
        detail: "This serial looks like a wallet style serial, but its checksum does not match. A typo or a forged code fails this check before any chain lookup. Do not trust it.",
        product: null,
        scans: [],
        signatureOk: false,
        source: "checksum",
        chainAvailable: false,
        chainError: null,
        chainNotice: null,
        chain: null,
        checksum: checksum,
        gtin: gtin || null,
        serial: serial
      };
    }

    var found = findProduct(serial);
    var useGtin = gtin || (found ? found.product.gtin : null);

    function demoFallback(note, chainAvailable) {
      var v = verdictFor(serial, place);
      v.source = "demo";
      v.chainAvailable = !!chainAvailable;
      v.chainError = note || null;
      v.chainNotice = note || null;
      v.chain = null;
      v.checksum = checksum;
      v.gtin = useGtin;
      v.serial = serial;
      return v;
    }

    if (!useGtin) {
      return demoFallback("No GTIN was supplied, and this serial is not in the demo data, so the chain cannot be queried. A chain lookup needs GTIN plus serial. Showing demo data only.", false);
    }
    var ethersLib = getEthers();
    if (!ethersLib) {
      return demoFallback("The chain library did not load, so the Polygon Amoy chain could not be reached. Showing demo data only.", false);
    }
    var conn;
    try {
      conn = await connectChain(ethersLib);
    } catch (e) {
      return demoFallback("The Polygon Amoy chain could not be reached (" + (e && e.message ? e.message : "RPC error") + "). Showing demo data only.", false);
    }
    var used;
    try {
      used = await withTimeout(conn.contract.isSerialUsed(useGtin, serial), 15000, "isSerialUsed");
    } catch (e) {
      return demoFallback("The chain call failed (" + (e && e.message ? e.message : "RPC error") + "). Showing demo data only.", false);
    }
    if (!used[0]) {
      return demoFallback("This serial is not registered on the Polygon Amoy contract. Showing demo data only, not on chain.", true);
    }

    var onChain;
    var onChainEvents = [];
    var verified;
    try {
      onChain = await withTimeout(conn.contract.getProduct(useGtin, serial), 15000, "getProduct");
      try {
        onChainEvents = await withTimeout(conn.contract.getEvents(useGtin, serial), 15000, "getEvents");
      } catch (e) {
        onChainEvents = [];
      }
      var expectedHash = null;
      var hashChecked = false;
      if (found) {
        expectedHash = ethersLib.keccak256(ethersLib.toUtf8Bytes(canonicalBirthJson(found.product, serial)));
        hashChecked = true;
      }
      verified = await withTimeout(
        conn.contract.verifyProduct(useGtin, serial, expectedHash || ethersLib.ZeroHash),
        15000,
        "verifyProduct"
      );
    } catch (e) {
      return demoFallback("The chain call failed (" + (e && e.message ? e.message : "RPC error") + "). Showing demo data only.", false);
    }

    var chain = {
      source: "chain",
      address: CHAIN.address,
      explorerUrl: CHAIN.explorer + "/address/" + CHAIN.address,
      rpc: conn.rpc,
      productHash: onChain.productHash,
      serialHash: onChain.serialHash,
      maker: onChain.maker,
      signer: onChain.signer,
      batch: onChain.batch,
      expiry: Number(onChain.expiry),
      registeredAt: Number(onChain.registeredAt),
      deactivated: onChain.deactivated,
      deactivatedReason: onChain.deactivatedReason,
      concealedUsed: onChain.concealedUsed,
      scanCount: Number(onChain.scanCount),
      hashMatches: hashChecked ? verified[1] : null,
      hashChecked: hashChecked,
      signatureOk: verified[3],
      events: Array.prototype.map.call(onChainEvents || [], function (ev) {
        return { eventType: ev.eventType, what: ev.what, location: ev.location, whenText: ev.whenText, how: ev.how };
      })
    };

    var product;
    if (found) {
      product = found.product;
    } else {
      product = {
        name: "Product registered on chain",
        maker: onChain.maker,
        makerLocation: "On chain record only, not in the demo data",
        batch: onChain.batch,
        gtin: useGtin,
        produced: "",
        expiry: new Date(Number(onChain.expiry) * 1000).toISOString().slice(0, 10),
        labResult: "",
        certificates: [],
        events: []
      };
    }

    var scanCount = Number(onChain.scanCount);
    if (onChain.deactivated) {
      return chainVerdict("red", "Deactivated", onChain.deactivatedReason || "This serial was deactivated on chain. Do not use this product.", product, chain, checksum, useGtin, serial, verified[3]);
    }
    if (!verified[3]) {
      return chainVerdict("red", "Signature does not match", "The signature stored on chain does not recover to the maker. Do not trust this product.", product, chain, checksum, useGtin, serial, false);
    }
    if (hashChecked && !verified[1]) {
      return chainVerdict("red", "Record changed", "The off chain record does not match the hash stored on chain. The record was changed after registration. Do not trust it.", product, chain, checksum, useGtin, serial, verified[3]);
    }
    if (onChain.concealedUsed) {
      return chainVerdict("red", "Already used", "The concealed single use code for this unit was already checked on chain. A genuine unopened pack would show Green on first check.", product, chain, checksum, useGtin, serial, verified[3]);
    }
    if (scanCount > 0) {
      return chainVerdict("amber", "Scanned before", "This code has been scanned " + scanCount + (scanCount === 1 ? " time" : " times") + " on chain before. That is a warning sign for a copied code.", product, chain, checksum, useGtin, serial, verified[3]);
    }
    return chainVerdict("green", "Authentic, first use", "This serial is registered on Polygon Amoy, the signature checks out" + (hashChecked ? ", the hash matches the off chain record" : "") + ", the concealed code has not been used, and the on chain scan count is zero.", product, chain, checksum, useGtin, serial, verified[3]);
  }

  /* v0.3 LIVE verdict. Live is the default, demo is only a test mode.
     Same chain lookup as verdictOnChain, but no demo fallback.
     Not on chain means Red, Not registered on TrueOrigin.
     Chain unreachable means Red, Chain could not be reached, with the
     reason, so a shopper never mistakes a failed lookup for a verdict. */
  async function verdictLive(serial, gtin, place) {
    var v = await verdictOnChain(serial, gtin, place);
    if (v.source === "chain") {
      v.source = "live";
      return v;
    }
    if (v.source === "checksum") {
      v.source = "live";
      return v;
    }
    var notice = v.chainNotice || "";
    if (v.chainAvailable && notice.indexOf("not registered") >= 0) {
      return {
        level: "red",
        title: "Not registered on TrueOrigin",
        detail: "This serial is not registered on the Polygon Amoy contract. No maker registered this exact unit, so do not trust it.",
        product: null,
        scans: [],
        signatureOk: false,
        source: "live",
        chainAvailable: true,
        chainError: null,
        chainNotice: notice,
        chain: null,
        checksum: v.checksum || null,
        gtin: v.gtin || gtin || null,
        serial: v.serial || String(serial || "").trim().toUpperCase()
      };
    }
    return {
      level: "red",
      title: "Chain could not be reached",
      detail: "The live check could not reach Polygon Amoy. " + (notice || "Try again in a moment.") + " This is not a verdict about the product, the chain was not checked.",
      product: null,
      scans: [],
      signatureOk: false,
      source: "live",
      chainAvailable: false,
      chainError: notice || null,
      chainNotice: notice || null,
      chain: null,
      checksum: v.checksum || null,
      gtin: v.gtin || gtin || null,
      serial: v.serial || String(serial || "").trim().toUpperCase()
    };
  }

  global.TrueOriginVerify = {
    demo: DEMO,
    chain: CHAIN,
    findProduct: findProduct,
    loadExamples: loadExamples,
    verdictFor: verdictFor,
    verdictOnChain: verdictOnChain,
    verdictLive: verdictLive,
    canonicalBirthJson: canonicalBirthJson,
    recordScan: recordScan
  };
})(typeof window !== "undefined" ? window : globalThis);
