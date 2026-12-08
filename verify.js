/* TrueOrigin verify logic. Chain first, demo fallback.
   v0.4 adds verified makers. A full Green is only for Verified or
   Certified makers. An Unverified maker gets Amber, never Green,
   and a Pending maker gets Amber too. The live contract is v0.8,
   deployed 2026-12-08, so the verification lookup calls the v0.8
   view functions first and falls back to the v0.3
   makerInfo verified flag when they are not on chain yet.
   Reads are free view calls. No wallet, no private key, no gas.
   The private key in .env is never used here. */
(function (global) {
  "use strict";

  /* Live contract, Polygon Amoy. Source of truth for the address is
     deployments/amoy.json. Do not change the address here without
     updating that file and docs/BLOCKCHAIN.md as well. */
  /* v0.8 adds expiry in the verdict, a hash required for a full
     Green, a cannot verify concealed code state when no hash
     exists, parallel chain reads with a short cache, scan anomaly
     flags, an authorised seller registry, French verdicts, and an
     offline state. Live contract is v0.8, deployed 2026-12-08. Reads
     go to the views contract, writes go to the registry. */
  var CHAIN = {
    name: "Polygon Amoy",
    chainId: 80002,
    address: "0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7",
    viewsAddress: "0x18e018F13884f6eaaE01ac2b44ac3e2affffEfF1",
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
      "function isSerialUsed(string gtin, string serial) view returns (bool exists, uint256 scanCount, bool concealedUsed)",
      "function makerVerificationLevel(address maker) view returns (uint8)",
      "function getMakerVerification(address maker) view returns (uint8 level, bytes32 evidenceHash, uint64 verifiedAt, bytes32 labAttestationHash, bool deactivated)",
      "function getMakerProfile(address maker) view returns (string companyPrefix, string domain, string gs1Prefix, string businessReg)",
      "function productVerificationLevel(string gtin, string serial) view returns (uint8)",
      "function getPrefixOwner(string companyPrefix) view returns (address)"
    ],
    /* v0.3 fallback ABI for the verification lookup, kept for
       reading old v0.3 records. The live contract is v0.8. */
    oldMakerAbi: [
      "function makerInfo(address maker) view returns (bool approved, bool verified, bool openMaker, string name)",
      "function isVerifiedMaker(address maker) view returns (bool)"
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
        },
        /* v0.8 authorised sellers. A shop that is not on this list
           is not necessarily fake, but the shopper is warned in
           plain language to check with the maker. */
        authorisedSellers: [
          { name: "London Market Store", place: "London, United Kingdom" },
          { name: "Ilorin Farmers Market", place: "Ilorin, Nigeria" }
        ]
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
        },
        authorisedSellers: [
          { name: "Casablanca Olive Hall", place: "Casablanca, Morocco" }
        ]
      }
    ]
  };

  /* v0.4 verification levels. 0 Unverified, 1 Pending, 2 Verified,
     3 Certified. A maker can test while Unverified, but a shopper
     only gets a full Green from a Verified or Certified maker. */
  var VERIFICATION_LEVELS = {
    0: { label: "Unverified", badge: "Unverified producer", allows: "Test only. Products show Amber in Live mode, never a full Green." },
    1: { label: "Pending", badge: "Pending verification", allows: "Evidence submitted, waiting for human review. Products show Amber in Live mode." },
    2: { label: "Verified", badge: "Verified producer", allows: "Business registration plus GS1 company prefix plus company domain checked by a human reviewer. Products can show Green." },
    3: { label: "Certified", badge: "Certified producer", allows: "Verified plus a lab attestation on file. Products can show Green with a Certified badge." }
  };
  function verificationLabel(level) {
    var entry = VERIFICATION_LEVELS[Number(level)];
    return entry ? entry.label : "Unknown";
  }
  function verificationBadge(level) {
    var entry = VERIFICATION_LEVELS[Number(level)];
    return entry ? entry.badge : "Unknown verification";
  }
  function levelFromMakerInfo(approved, verified, openMaker) {
    if (!approved) { return 0; }
    return verified ? 2 : 0;
  }

  /* v0.8 expiry. An expired product is never Green, even when the
     chain record itself checks out. Expiry is checked in the
     verdict, chain and demo, before any Green is given.
     expiring-soon means 30 days or less left. nowMs is injected
     in tests, otherwise Date.now(). */
  var EXPIRY_SOON_DAYS = 30;
  function expiryStatus(expiryUnixSeconds, nowMs) {
    var now = typeof nowMs === "number" ? nowMs : Date.now();
    var exp = Number(expiryUnixSeconds);
    if (!exp || isNaN(exp)) { return { status: "unknown", daysLeft: null }; }
    var msLeft = exp * 1000 - now;
    var daysLeft = Math.floor(msLeft / 86400000);
    if (msLeft <= 0) { return { status: "expired", daysLeft: daysLeft }; }
    if (daysLeft <= EXPIRY_SOON_DAYS) { return { status: "expiring-soon", daysLeft: daysLeft }; }
    return { status: "valid", daysLeft: daysLeft };
  }
  function parseExpiryToUnix(text) {
    var ms = Date.parse(String(text || "").trim());
    if (!ms || isNaN(ms)) { return 0; }
    return Math.floor(ms / 1000);
  }
  /* Fold an expiry status into a base verdict. Expired is Red.
     Expiring soon caps a Green at Amber and adds a plain note to
     an Amber. Red stays Red, with the expiry noted. */
  function applyExpiry(baseLevel, baseTitle, baseDetail, expiryUnixSeconds, nowMs) {
    var st = expiryStatus(expiryUnixSeconds, nowMs);
    if (st.status === "expired") {
      var ago = st.daysLeft === -1 ? "yesterday" : Math.abs(st.daysLeft) + " days ago";
      return { level: "red", title: "Expired", detail: "This product expired " + ago + ". Do not use it, even though the chain record itself checks out. " + baseDetail, expiryStatus: st };
    }
    if (st.status === "expiring-soon") {
      var note = " This product expires in " + st.daysLeft + (st.daysLeft === 1 ? " day" : " days") + ", so use it soon.";
      if (baseLevel === "green") {
        return { level: "amber", title: "Expiring soon", detail: baseDetail + note, expiryStatus: st };
      }
      return { level: baseLevel, title: baseTitle, detail: baseDetail + note, expiryStatus: st };
    }
    return { level: baseLevel, title: baseTitle, detail: baseDetail, expiryStatus: st };
  }

  /* v0.8 scan anomaly. The same serial seen in two places at once
     is a copied code until proven otherwise. A scan counts as an
     anomaly when the recorded scans cover two or more distinct
     places, and either two of them fall within 24 hours of each
     other, or the current place is a third distinct place. Scans
     without a parseable time still count for the distinct places
     warning. Returns { flagged, places, reason }. */
  function detectScanAnomaly(scans, place, nowMs) {
    var list = scans || [];
    var places = [];
    var times = [];
    var i = 0;
    for (i = 0; i < list.length; i++) {
      var p = list[i].place || list[i].location || "";
      if (p && places.indexOf(p) < 0) { places.push(p); }
      var t = Date.parse(list[i].at || list[i].whenText || list[i].recordedAt || "");
      if (!isNaN(t)) { times.push(t); }
    }
    var current = String(place || "").trim();
    var out = { flagged: false, places: places, reason: "" };
    if (places.length < 2) { return out; }
    var closePair = false;
    var a = 0;
    var b = 0;
    for (a = 0; a < times.length; a++) {
      for (b = a + 1; b < times.length; b++) {
        if (Math.abs(times[a] - times[b]) <= 24 * 60 * 60 * 1000) { closePair = true; }
      }
    }
    var thirdPlace = current && places.indexOf(current) < 0;
    if (closePair || thirdPlace) {
      out.flagged = true;
      out.reason = "This serial has been seen in " + places.length + " different places (" + places.join(", ") + ")" + (closePair ? ", with two scans less than a day apart" : "") + (thirdPlace ? ", and you are scanning from a new place, " + current : "") + ". One real unit cannot be in two places at once, so this code looks copied.";
    } else {
      out.reason = "This serial has been seen in " + places.length + " different places (" + places.join(", ") + ").";
    }
    return out;
  }

  /* v0.8 authorised seller registry. Demo sellers live on the
     product in DEMO. A producer adds their own sellers from the
     producer page, stored in this browser under
     trueorigin_sellers_v1, as { makerName: [{ name, place }] }.
     checkSeller returns { listed, sellers, maker }. A place that
     is not listed is a warning, not proof of a fake. */
  var SELLER_KEY = "trueorigin_sellers_v1";
  function loadSellers() {
    try {
      if (typeof localStorage === "undefined") { return {}; }
      return JSON.parse(localStorage.getItem(SELLER_KEY) || "{}") || {};
    } catch (e) { return {}; }
  }
  function saveSellers(all) {
    try {
      if (typeof localStorage !== "undefined") { localStorage.setItem(SELLER_KEY, JSON.stringify(all)); }
    } catch (e) { /* storage blocked, registry stays in memory for this visit */ }
  }
  function listAuthorisedSellers(maker) {
    var all = loadSellers();
    var extra = all[String(maker || "")] || [];
    var demo = [];
    var i = 0;
    for (i = 0; i < DEMO.products.length; i++) {
      if (DEMO.products[i].maker === maker && DEMO.products[i].authorisedSellers) {
        demo = demo.concat(DEMO.products[i].authorisedSellers);
      }
    }
    return demo.concat(extra);
  }
  function addAuthorisedSeller(maker, name, place) {
    var all = loadSellers();
    var key = String(maker || "").trim();
    if (!key || !String(name || "").trim() || !String(place || "").trim()) {
      return { ok: false, error: "Fill in the maker, the seller name, and the place." };
    }
    if (!all[key]) { all[key] = []; }
    all[key].push({ name: String(name).trim(), place: String(place).trim(), addedAt: new Date().toISOString() });
    saveSellers(all);
    return { ok: true, sellers: all[key] };
  }
  function checkSeller(maker, place) {
    var sellers = listAuthorisedSellers(maker);
    var p = String(place || "").trim().toLowerCase();
    if (!p) { return { listed: null, sellers: sellers, maker: maker }; }
    var found = null;
    var i = 0;
    for (i = 0; i < sellers.length; i++) {
      if (String(sellers[i].place || "").trim().toLowerCase() === p) { found = sellers[i]; break; }
    }
    return { listed: !!found, seller: found || null, sellers: sellers, maker: maker };
  }

  /* v0.8 offline. A scan needs the internet to reach the chain,
     so an offline browser cannot check anything. The verdict says
     so plainly instead of guessing. */
  function isOffline() {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.onLine === "boolean") {
        return navigator.onLine === false;
      }
    } catch (e) { /* no navigator, treat as online */ }
    return false;
  }

  /* v0.8 French verdicts. English is the default. setLanguage
     switches the verdict screen; unknown keys fall back to
     English. Only the verdict titles and the main detail lines
     are translated, the on chain record table stays in English. */
  var VERDICT_STRINGS = {
    en: {
      "Authentic, first use": "Authentic, first use",
      "Scanned before": "Scanned before",
      "Already used": "Already used",
      "Deactivated": "Deactivated",
      "Not found": "Not found",
      "Not registered on TrueOrigin": "Not registered on TrueOrigin",
      "Chain could not be reached": "Chain could not be reached",
      "Checksum does not match": "Checksum does not match",
      "Signature does not match": "Signature does not match",
      "Record changed": "Record changed",
      "Unverified producer": "Unverified producer",
      "Pending verification": "Pending verification",
      "Maker deactivated after a claim": "Maker deactivated after a claim",
      "Expired": "Expired",
      "Expiring soon": "Expiring soon",
      "Record not available to check": "Record not available to check",
      "You are offline": "You are offline",
      "Cannot verify concealed code": "Cannot verify concealed code"
    },
    fr: {
      "Authentic, first use": "Authentique, première utilisation",
      "Scanned before": "Déjà scanné",
      "Already used": "Déjà utilisé",
      "Deactivated": "Désactivé",
      "Not found": "Introuvable",
      "Not registered on TrueOrigin": "Non enregistré sur TrueOrigin",
      "Chain could not be reached": "Chaîne injoignable",
      "Checksum does not match": "La somme de contrôle ne correspond pas",
      "Signature does not match": "La signature ne correspond pas",
      "Record changed": "Enregistrement modifié",
      "Unverified producer": "Producteur non vérifié",
      "Pending verification": "Vérification en attente",
      "Maker deactivated after a claim": "Producteur désactivé après une réclamation",
      "Expired": "Expiré",
      "Expiring soon": "Expire bientôt",
      "Record not available to check": "Enregistrement indisponible pour vérification",
      "You are offline": "Vous êtes hors ligne",
      "Cannot verify concealed code": "Impossible de vérifier le code dissimulé"
    }
  };
  var VERDICT_DETAILS_FR = {
    "Expired": "Ce produit est périmé. Ne l'utilisez pas, même si l'enregistrement sur la chaîne semble correct.",
    "Expiring soon": "Ce produit expire bientôt, utilisez-le vite.",
    "Record not available to check": "L'enregistrement hors chaîne de ce produit n'a pas pu être récupéré, donc son empreinte n'a pas pu être vérifiée. La signature sur la chaîne est correcte, mais sans l'enregistrement, ce produit ne peut pas obtenir un feu vert complet.",
    "You are offline": "Vous êtes hors ligne. Cette vérification a besoin d'Internet pour joindre la chaîne, elle ne peut donc pas être faite maintenant. Réessayez quand vous serez en ligne.",
    "Cannot verify concealed code": "Aucun enregistrement du producteur avec l'empreinte du code dissimulé n'est disponible dans ce navigateur, ce code ne peut donc pas être vérifié. Ne le considérez pas comme une première utilisation."
  };
  var currentLanguage = "en";
  function setLanguage(lang) {
    /* v0.8 i18n: the language files own the language. When
       core/i18n.js is loaded, it is the source of truth, and this
       keeps the verdict language in sync with the page language.
       Without it, the built in English and French tables below
       still work, so old pages and tests keep working. */
    if (global.TrueOriginI18n && global.TrueOriginI18n.setLanguage) {
      currentLanguage = global.TrueOriginI18n.setLanguage(lang);
      return currentLanguage;
    }
    currentLanguage = (String(lang || "en").toLowerCase().indexOf("fr") === 0) ? "fr" : "en";
    return currentLanguage;
  }
  function getLanguage() {
    if (global.TrueOriginI18n && global.TrueOriginI18n.getLanguage) {
      return global.TrueOriginI18n.getLanguage();
    }
    return currentLanguage;
  }
  /* English verdict title to i18n key, so the language files can
     translate every verdict. The built in tables below are the
     fallback when i18n.js is not loaded, or a key is missing. */
  var VERDICT_TITLE_KEYS = {
    "Authentic, first use": "authenticFirstUse",
    "Scanned before": "scannedBefore",
    "Already used": "alreadyUsed",
    "Deactivated": "deactivated",
    "Not found": "notFound",
    "Not registered on TrueOrigin": "notRegistered",
    "Chain could not be reached": "chainUnreachable",
    "Checksum does not match": "checksumMismatch",
    "Signature does not match": "signatureMismatch",
    "Record changed": "recordChanged",
    "Unverified producer": "unverifiedProducer",
    "Pending verification": "pendingVerification",
    "Maker deactivated after a claim": "makerDeactivated",
    "Expired": "expired",
    "Expiring soon": "expiringSoon",
    "Record not available to check": "recordNotAvailable",
    "You are offline": "offline",
    "Cannot verify concealed code": "cannotVerifyConcealed"
  };
  var VERDICT_DETAIL_KEYS = {
    "Expired": "detailExpired",
    "Expiring soon": "detailExpiringSoon",
    "Record not available to check": "detailRecordNotAvailable",
    "You are offline": "detailOffline",
    "Cannot verify concealed code": "detailCannotVerifyConcealed"
  };
  function translateTitle(title, lang) {
    var l = lang || currentLanguage;
    if (global.TrueOriginI18n && global.TrueOriginI18n.hasTranslation) {
      var key = VERDICT_TITLE_KEYS[title];
      if (key && global.TrueOriginI18n.hasTranslation(key, l)) {
        return global.TrueOriginI18n.t(key, l);
      }
    }
    var table = VERDICT_STRINGS[l] || VERDICT_STRINGS.en;
    return table[title] || VERDICT_STRINGS.en[title] || title;
  }
  function localizeVerdict(verdict, lang) {
    var l = lang || currentLanguage;
    if (l === "en" || !verdict) { return verdict; }
    var out = {};
    var k = "";
    for (k in verdict) { out[k] = verdict[k]; }
    out.title = translateTitle(verdict.title, l);
    var dkey = VERDICT_DETAIL_KEYS[verdict.title];
    if (dkey && global.TrueOriginI18n && global.TrueOriginI18n.hasTranslation && global.TrueOriginI18n.hasTranslation(dkey, l)) {
      out.detail = global.TrueOriginI18n.t(dkey, l);
    } else if (l === "fr" && VERDICT_DETAILS_FR[verdict.title]) {
      out.detail = VERDICT_DETAILS_FR[verdict.title];
    }
    out.language = l;
    return out;
  }

  function applyVerificationLevel(baseLevel, baseTitle, baseDetail, level) {
    var n = Number(level);
    if (isNaN(n)) { n = 0; }
    var label = verificationLabel(n);
    var badge = verificationBadge(n);
    if (baseLevel === "red") {
      return { level: "red", title: baseTitle, detail: baseDetail, verificationLevel: n, verificationLabel: label, verificationBadge: badge };
    }
    if (n === 3) {
      return { level: baseLevel, title: baseTitle, detail: baseDetail + " Maker is Certified, with a lab attestation on file.", verificationLevel: n, verificationLabel: label, verificationBadge: badge };
    }
    if (n === 2) {
      return { level: baseLevel, title: baseTitle, detail: baseDetail + " Maker is Verified.", verificationLevel: n, verificationLabel: label, verificationBadge: badge };
    }
    if (n === 1) {
      return { level: "amber", title: "Pending verification", detail: "This maker has submitted verification evidence and is waiting for human review. The product record itself checks out, but the maker is not verified yet. Check with the company directly before you trust this product.", verificationLevel: n, verificationLabel: label, verificationBadge: badge };
    }
    return { level: "amber", title: "Unverified producer", detail: "This product was registered by a maker that TrueOrigin has not verified. The chain record itself checks out, but TrueOrigin does not know if this maker is the real company. Check with the company directly before you trust this product. An unverified maker never gets a full Green.", verificationLevel: n, verificationLabel: label, verificationBadge: badge };
  }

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

  function verdictFor(serial, place, opts) {
    var nowMs = (opts && typeof opts.now === "number") ? opts.now : Date.now();
    var found = findProduct(serial);
    var ledger = (global.TrueOriginLedger) ? global.TrueOriginLedger.load() : { records: {}, scans: {}, chain: [] };
    var localScans = ledger.scans[serial] || [];
    if (!found) {
      return { level: "red", title: "Not found", detail: "This serial is not in the demo records. In a real system this would mean no verified maker registered it. Do not trust it.", product: null, scans: localScans, signatureOk: false, anomaly: detectScanAnomaly(localScans, place, nowMs) };
    }
    var product = found.product;
    var info = found.info;
    var allScans = info.scans.concat(localScans);
    var anomaly = detectScanAnomaly(allScans, place, nowMs);
    var expiryUnix = parseExpiryToUnix(product.expiry);
    var base = null;
    if (info.deactivated) {
      base = { level: "red", title: "Deactivated", detail: info.deactivatedReason || "This serial was deactivated. Do not use this product." };
    } else if (info.concealedUsed) {
      base = { level: "red", title: "Already used", detail: "The concealed single use code for this unit was already checked. A genuine unopened pack would show Green on first check. This one has been used before." };
    } else if (allScans.length > 0) {
      var places = [];
      var i = 0;
      for (i = 0; i < allScans.length; i++) { if (places.indexOf(allScans[i].place) < 0) { places.push(allScans[i].place); } }
      var detail = "This code has been scanned " + allScans.length + (allScans.length === 1 ? " time" : " times") + " before. First scan was in " + allScans[0].place + " on " + allScans[0].at + ".";
      if (places.length > 1) { detail += " It has been seen in more than one place, which is a warning sign for a copied code."; }
      if (place && places.indexOf(place) < 0) { detail += " You are scanning from a new place."; }
      base = { level: "amber", title: "Scanned before", detail: detail };
    } else {
      base = { level: "green", title: "Authentic, first use", detail: "Signatures check out, the concealed code has not been used, and this serial has not been scanned before in the demo records." };
    }
    /* v0.8 expiry: an expired product is Red, expiring soon caps
       Green at Amber. Anomaly is attached, never hidden. */
    var withExpiry = applyExpiry(base.level, base.title, base.detail, expiryUnix, nowMs);
    if (anomaly.flagged && withExpiry.level !== "red") {
      withExpiry.detail += " Warning: " + anomaly.reason;
    }
    return { level: withExpiry.level, title: withExpiry.title, detail: withExpiry.detail, product: product, scans: allScans, signatureOk: true, anomaly: anomaly, expiryStatus: withExpiry.expiryStatus, sellerCheck: checkSeller(product.maker, place) };
  }

  function recordScan(serial, place) {
    if (global.TrueOriginLedger) {
      var data = global.TrueOriginLedger.load();
      global.TrueOriginLedger.addScan(data, serial, place || "Your location", "scan");
    }
  }

  /* Relayer client, v0.6. The relayer pays Amoy test gas so a
     producer can register with no wallet and a shopper concealed
     use can be recorded on chain. The URL is set in producer.html
     and scan.html as RELAYER_URL, empty by default, which means
     the relayer is not live yet. Nothing here holds a private
     key. The relayer key stays server side only.
     Verification is not lowered: the relayer checks
     makerVerificationLevel before a Live batch, and a batch from
     an Unverified maker is rejected for Live use. */
  var relayerUrl = "";
  function setRelayerUrl(url) {
    relayerUrl = String(url || "").trim().replace(/\/+$/, "");
  }
  function relayerConfigured() {
    return !!relayerUrl;
  }
  async function relayerPost(path, body) {
    if (!relayerUrl) {
      return { ok: false, error: "relayer-not-configured", detail: "The relayer is not live yet. Set RELAYER_URL to use it." };
    }
    var res = await fetch(relayerUrl + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    });
    var json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    if (!json) {
      return { ok: false, error: "relayer-bad-response", detail: "The relayer answered, but not with JSON. Status " + res.status + "." };
    }
    json.httpStatus = res.status;
    return json;
  }
  function relayerUseConcealed(gtin, serial, code, place, packType) {
    return relayerPost("/use-concealed", { gtin: gtin, serial: serial, code: code, place: place || "", packType: packType || "box" });
  }
  function relayerRecordScan(gtin, serial, place) {
    return relayerPost("/record-scan", { gtin: gtin, serial: serial, place: place || "" });
  }
  function relayerRegisterBatch(body) {
    return relayerPost("/register-batch", body);
  }
  function relayerRegisterMaker(body) {
    return relayerPost("/register-maker", body);
  }
  function relayerSubmitVerification(body) {
    return relayerPost("/submit-verification", body);
  }
  function relayerClaimPrefix(body) {
    return relayerPost("/claim-prefix", body);
  }
  function relayerResolveSerial(serial) {
    return relayerPost("/resolve-serial", { serial: serial });
  }

  /* Serials the site itself published, with the GTIN they were
     registered under. A bare serial carries no GTIN, and the
     contract is keyed by GTIN plus serial, so a bare serial
     cannot be looked up on chain without one. These are the
     published examples only, never a guess: the serial below
     was verified on chain, GTIN 09506000134352, batch
     TSTE2026A, block 54929744. Any other serial must resolve
     through the relayer, which knows the GTIN of every batch
     it registered, or the shopper must supply the GTIN. */
  var KNOWN_LIVE_SERIALS = {
    "TSTEHONEPVB06A96IBR31JMN": "09506000134352"
  };
  /* Resolve a bare serial to its GTIN. First the relayer, when
     it is set, because it knows every batch it registered.
     Then the published known serials above. Returns the GTIN
     string, or null when no GTIN can be found. Never guesses
     a GTIN, and never claims the chain could not be reached
     when the chain was never queried. opts, for tests only:
     { resolveGtin } is a function taking the serial and
     returning a GTIN string or null, used instead of the
     relayer and the known map. */
  async function resolveGtin(serial, opts) {
    serial = String(serial || "").trim().toUpperCase();
    if (!serial) { return null; }
    if (opts && typeof opts.resolveGtin === "function") {
      try {
        var injected = await opts.resolveGtin(serial);
        if (injected) { return String(injected).trim(); }
      } catch (e) { /* fall through to the relayer and the known map */ }
    }
    if (relayerUrl) {
      try {
        var res = await relayerResolveSerial(serial);
        if (res && res.ok && res.gtin) { return String(res.gtin).trim(); }
      } catch (e) { /* fall through to the known map */ }
    }
    if (KNOWN_LIVE_SERIALS[serial]) { return KNOWN_LIVE_SERIALS[serial]; }
    return null;
  }

  /* Concealed code check, v0.5, fixed v0.8. Local only, in this
     browser. The producer record holds the SHA 256 hash of serial
     plus code, never the code itself. When a hash is supplied, the
     entered code is hashed and compared. When no hash is supplied,
     for a live serial with no producer record in this browser, the
     check returns Cannot verify concealed code, it never accepts
     an 8 character code as a first use. Either way the use is
     recorded in local storage only. On chain recording needs a gas
     paying relayer. When RELAYER_URL is set, the scan page records
     the use on chain through the relayer instead. */
  var CONCEALED_USED_KEY = "trueorigin_concealed_used_v1";

  function loadConcealedUsed() {
    try {
      if (typeof localStorage === "undefined") { return {}; }
      return JSON.parse(localStorage.getItem(CONCEALED_USED_KEY) || "{}") || {};
    } catch (e) { return {}; }
  }

  function saveConcealedUsed(used) {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(CONCEALED_USED_KEY, JSON.stringify(used));
      }
    } catch (e) { /* storage blocked, check still returns a verdict for this visit */ }
  }

  async function checkConcealedCode(serial, code, expectedHash, packType) {
    var s = String(serial || "").trim().toUpperCase();
    var c = String(code || "").trim().toUpperCase();
    var pack = (global.TrueOriginIdentity && global.TrueOriginIdentity.packTypeInfo)
      ? global.TrueOriginIdentity.packTypeInfo(packType || "box")
      : { id: "box", label: "Box", placement: "Inside the pack, under a seal" };
    if (!pack) {
      return { ok: false, status: "invalid-pack-type", title: "Pack type is not recognised", detail: "The pack type '" + String(packType || "") + "' is not one of the TrueOrigin pack types. Choose a pack type from the list on the scan page and try again. An unknown pack type is never treated as a box." };
    }
    if (!s) { return { ok: false, status: "missing", title: "No serial to check", detail: "Check the public QR first, then enter the concealed code." }; }
    if (c.length !== 8 || !/^[A-Z0-9]{8}$/.test(c)) {
      return { ok: false, status: "bad-format", title: "That code does not look right", detail: "A concealed code is 8 characters, letters A to Z plus digits 0 to 9. Check the code " + pack.placement.toLowerCase() + " and try again.", packType: pack.id, placement: pack.placement };
    }
    var used = loadConcealedUsed();
    if (used[s]) {
      return { ok: false, status: "used", title: "Already used", detail: "This concealed code was already checked on " + (used[s].usedAt || "an earlier visit") + " in this browser. A genuine unopened pack shows First use. This one has been used before, so do not trust it as new.", packType: pack.id, placement: pack.placement, usedAt: used[s].usedAt || null };
    }
    if (!expectedHash) {
      /* v0.8: no hash, no check. A concealed code can only be
         verified against the hash in the producer record. Without
         it, an 8 character code is not a first use, it is
         unverifiable, and saying First use would be a false
         Green for the second check. Nothing is recorded. */
      return { ok: false, status: "no-hash", title: "Cannot verify concealed code", detail: "No producer record with a concealed code hash is available in this browser, so this code cannot be checked. Do not treat it as a first use. Ask the maker for the record, or check the public QR again when the record is published.", packType: pack.id, placement: pack.placement };
    }
    var matches = false;
    try {
      matches = await global.TrueOriginIdentity.verifyConcealedCode(s, c, expectedHash);
    } catch (e) { matches = false; }
    if (!matches) {
      return { ok: false, status: "mismatch", title: "Concealed code does not match", detail: "The code you entered does not match the code recorded for this serial. Check the code " + pack.placement.toLowerCase() + " and try again. If it still fails, the product may be fake.", packType: pack.id, placement: pack.placement };
    }
    used[s] = { codeHash: expectedHash || null, usedAt: new Date().toISOString(), packType: pack.id };
    saveConcealedUsed(used);
    return { ok: true, status: "first-use", title: "First use, concealed code checks out", detail: "The concealed code " + pack.placement.toLowerCase() + " has not been used before in this browser. This is the second check, after the public QR check. Note: this use is recorded on this device only, unless the relayer is set. When RELAYER_URL is set on the scan page, this use is also recorded on chain, so any other shopper will see Already used.", packType: pack.id, placement: pack.placement };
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
        /* v0.8: reads live on the views contract, not the registry. */
        var contract = new ethersLib.Contract(CHAIN.viewsAddress, CHAIN.abi, provider);
        return { provider: provider, contract: contract, rpc: rpc };
      }).catch(function () { return next(); });
    }
    return attempt.then(next);
  }

  function chainVerdict(level, title, detail, product, chain, checksum, gtin, serial, signatureOk, verification, extras) {
    var v = {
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
      serial: serial,
      anomaly: (extras && extras.anomaly) || { flagged: false, places: [], reason: "" },
      expiryStatus: (extras && extras.expiryStatus) || { status: "unknown", daysLeft: null },
      sellerCheck: (extras && extras.sellerCheck) || { listed: null, sellers: [], maker: product ? product.maker : "" }
    };
    if (verification) {
      v.verificationLevel = verification.verificationLevel;
      v.verificationLabel = verification.verificationLabel;
      v.verificationBadge = verification.verificationBadge;
    }
    return v;
  }

  /* Look up a maker verification record. Tries the v0.4 views first.
     On the live v0.3 contract they do not exist yet, so the call
     reverts and we fall back to the v0.3 makerInfo verified flag.
     Returns { level, label, domain, gs1Prefix, companyPrefix,
     businessReg, verifiedAt, labAttestationHash, deactivated,
     productLevel, source }. Never throws. */
  async function lookupMakerVerification(conn, ethersLib, maker, gtin, serial) {
    var out = {
      level: 0,
      label: "Unverified",
      domain: "",
      gs1Prefix: "",
      companyPrefix: "",
      businessReg: "",
      verifiedAt: 0,
      labAttestationHash: "0x0000000000000000000000000000000000000000000000000000000000000000",
      deactivated: false,
      productLevel: null,
      source: "unknown"
    };
    /* v0.8: the three v0.4 views are independent, so they run in
       parallel instead of one after another. getMakerVerification
       falling back to the v0.3 makerInfo flag is the only
       sequential step, and only when the v0.4 view reverts. */
    var settled = await Promise.allSettled([
      withTimeout(conn.contract.getMakerVerification(maker), 15000, "getMakerVerification"),
      withTimeout(conn.contract.getMakerProfile(maker), 15000, "getMakerProfile"),
      withTimeout(conn.contract.productVerificationLevel(gtin, serial), 15000, "productVerificationLevel")
    ]);
    if (settled[0].status === "fulfilled") {
      var mv = settled[0].value;
      out.level = Number(mv[0]);
      out.verifiedAt = Number(mv[2]);
      out.labAttestationHash = mv[3];
      out.deactivated = !!mv[4];
      out.source = "v04";
    } else {
      try {
        var oldContract = new ethersLib.Contract(CHAIN.address, CHAIN.oldMakerAbi, conn.provider);
        var info = await withTimeout(oldContract.makerInfo(maker), 15000, "makerInfo");
        out.level = levelFromMakerInfo(info[0], info[1], info[2]);
        out.source = "v03-fallback";
      } catch (e2) {
        out.source = "unknown";
      }
    }
    if (settled[1].status === "fulfilled") {
      var mp = settled[1].value;
      out.companyPrefix = mp[0] || "";
      out.domain = mp[1] || "";
      out.gs1Prefix = mp[2] || "";
      out.businessReg = mp[3] || "";
    }
    if (settled[2].status === "fulfilled") {
      out.productLevel = Number(settled[2].value);
    }
    out.label = verificationLabel(out.level);
    return out;
  }

  /* v0.8 chain read cache. A scan reads the same record several
     times while a shopper checks the public QR and then the
     concealed code, so reads are cached in memory for 60 seconds.
     The cache is per GTIN plus serial and never stores a verdict,
     only the raw view results, so a new verdict always re-runs
     the checks. clearChainCache is for tests. */
  var CHAIN_CACHE_TTL_MS = 60000;
  var chainReadCache = {};
  var chainCacheStats = { hits: 0, misses: 0 };
  function chainCacheKey(gtin, serial) { return String(gtin) + "|" + String(serial); }
  function chainCacheGet(gtin, serial, nowMs) {
    var entry = chainReadCache[chainCacheKey(gtin, serial)];
    if (!entry) { chainCacheStats.misses += 1; return null; }
    if (nowMs - entry.at > CHAIN_CACHE_TTL_MS) { delete chainReadCache[chainCacheKey(gtin, serial)]; chainCacheStats.misses += 1; return null; }
    chainCacheStats.hits += 1;
    return entry;
  }
  function chainCacheSet(gtin, serial, value, nowMs) {
    value.at = nowMs;
    chainReadCache[chainCacheKey(gtin, serial)] = value;
  }
  function clearChainCache() {
    chainReadCache = {};
    chainCacheStats = { hits: 0, misses: 0 };
  }

  /* Chain first verdict. Order of checks:
     1. Wallet style serial checksum, local, before any chain call.
     2. Offline, local: an offline browser cannot check the chain.
     3. GTIN, from the input or from the demo data for this serial.
     4. Chain, isSerialUsed, then getProduct, getEvents and
        verifyProduct in parallel, then the maker verification
        lookup, also parallel inside. Reads are cached for 60
        seconds, so a second check of the same serial reuses them.
     Any step that cannot be done falls back to the demo verdict,
     with a plain note saying why, never failing silently.
     opts, for tests only: { now, connection, ethersLib }. A
     supplied connection skips connectChain, so tests can count
     RPC calls with a mock contract. */
  async function verdictOnChain(serial, gtin, place, opts) {
    serial = String(serial || "").trim().toUpperCase();
    var nowMs = (opts && typeof opts.now === "number") ? opts.now : Date.now();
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
    if (isOffline()) {
      return {
        level: "red",
        title: "You are offline",
        detail: "You are offline. This check needs the internet to reach the Polygon Amoy chain, so it cannot be checked right now. Try again when you are back online. This is not a verdict about the product, the chain was not checked.",
        product: null,
        scans: [],
        signatureOk: false,
        source: "live",
        chainAvailable: false,
        chainError: "offline",
        chainNotice: "You are offline.",
        chain: null,
        checksum: checksum,
        gtin: gtin || null,
        serial: serial,
        offline: true
      };
    }

    var found = findProduct(serial);
    var useGtin = gtin || (found ? found.product.gtin : null);
    if (!useGtin) {
      /* A bare serial carries no GTIN. Resolve it first, through
         the relayer, then through the serials this site published,
         before any chain call, so the chain is actually queried. */
      useGtin = await resolveGtin(serial, opts);
    }

    function demoFallback(note, chainAvailable) {
      var v = verdictFor(serial, place, { now: nowMs });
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
      /* No GTIN could be found for this serial, so the chain
         was never queried. Say exactly that, in plain words.
         Never say the chain could not be reached, and never
         fall back to demo data as if it were a verdict: a
         serial alone does not say which product it is. */
      return {
        level: "red",
        title: "GTIN missing",
        detail: "This serial alone does not say which product it is. A chain lookup needs the GTIN as well as the serial. Enter the full QR link, for example https://id.gs1.org/01/09506000134352/21/" + serial + ", or add the GTIN in the GTIN box on the scan page. This is not a verdict about the product, the chain was not checked.",
        product: null,
        scans: [],
        signatureOk: false,
        source: "gtin-missing",
        chainAvailable: false,
        chainError: "gtin-missing",
        chainNotice: "GTIN missing: this serial alone does not say which product it is.",
        chain: null,
        checksum: checksum,
        gtin: null,
        serial: serial
      };
    }
    var ethersLib = (opts && opts.ethersLib) || getEthers();
    if (!ethersLib) {
      return demoFallback("The chain library did not load, so the Polygon Amoy chain could not be reached. Showing demo data only.", false);
    }
    var conn;
    try {
      conn = (opts && opts.connection) || await connectChain(ethersLib);
    } catch (e) {
      return demoFallback("The Polygon Amoy chain could not be reached (" + (e && e.message ? e.message : "RPC error") + "). Showing demo data only.", false);
    }
    /* v0.8: one cached read set per serial. isSerialUsed is the
       gate, then getProduct, getEvents and verifyProduct run in
       parallel in one round, because none of them needs the
       others result. verifyProduct only needs the expected hash,
       which is computed locally from the demo record. Before this
       change the three calls ran one after another, 7 sequential
       view calls in total with the verification lookup. After,
       it is 2 rounds: isSerialUsed, then the parallel batch. */
    var cached = chainCacheGet(useGtin, serial, nowMs);
    var used;
    var onChain;
    var onChainEvents = [];
    var verified;
    var verification;
    var expectedHash = null;
    var hashChecked = false;
    if (found) {
      expectedHash = ethersLib.keccak256(ethersLib.toUtf8Bytes(canonicalBirthJson(found.product, serial)));
      hashChecked = true;
    }
    if (cached) {
      used = cached.used;
      onChain = cached.product;
      onChainEvents = cached.events;
      verified = cached.verified;
      verification = cached.verification;
    } else {
      try {
        used = await withTimeout(conn.contract.isSerialUsed(useGtin, serial), 15000, "isSerialUsed");
      } catch (e) {
        return demoFallback("The chain call failed (" + (e && e.message ? e.message : "RPC error") + "). Showing demo data only.", false);
      }
      if (!used[0]) {
        return demoFallback("This serial is not registered on the Polygon Amoy contract. Showing demo data only, not on chain.", true);
      }
      try {
        var reads = await Promise.all([
          withTimeout(conn.contract.getProduct(useGtin, serial), 15000, "getProduct"),
          withTimeout(conn.contract.getEvents(useGtin, serial), 15000, "getEvents").catch(function () { return []; }),
          withTimeout(conn.contract.verifyProduct(useGtin, serial, expectedHash || ethersLib.ZeroHash), 15000, "verifyProduct")
        ]);
        onChain = reads[0];
        onChainEvents = reads[1] || [];
        verified = reads[2];
      } catch (e) {
        return demoFallback("The chain call failed (" + (e && e.message ? e.message : "RPC error") + "). Showing demo data only.", false);
      }
      /* v0.4 verification lookup, with a v0.3 fallback. This runs
         after the product record is known, so the maker address is
         on chain. A failure here never blocks the verdict: the maker
         is treated as Unverified, which is the safe side. */
      verification = await lookupMakerVerification(conn, ethersLib, onChain.maker, useGtin, serial);
      chainCacheSet(useGtin, serial, { used: used, product: onChain, events: onChainEvents, verified: verified, verification: verification }, nowMs);
    }
    if (!used[0]) {
      return demoFallback("This serial is not registered on the Polygon Amoy contract. Showing demo data only, not on chain.", true);
    }

    var chain = {
      source: "chain",
      address: CHAIN.address,
      viewsAddress: CHAIN.viewsAddress,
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
      verificationLevel: verification.level,
      verificationLabel: verification.label,
      verificationBadge: verificationBadge(verification.level),
      makerDomain: verification.domain,
      makerGs1Prefix: verification.gs1Prefix,
      makerCompanyPrefix: verification.companyPrefix,
      makerVerifiedAt: verification.verifiedAt,
      makerLabAttestation: verification.labAttestationHash,
      makerDeactivated: verification.deactivated,
      productLevelAtRegistration: verification.productLevel,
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
    /* v0.4 gating, plus v0.8 expiry and hash required for Green.
       A maker deactivated after a claim is Red first. Otherwise
       the base verdict is gated by the verification level: full
       Green only for Verified or Certified, Amber for Unverified
       or Pending. Red stays Red. v0.8: an expired product is Red,
       expiring soon caps Green at Amber, and a full Green needs
       the off chain record, so the hash was actually checked.
       Without the record the verdict is capped at Amber, Record
       not available to check, even when the signature is fine. */
    var vinfo = { verificationLevel: verification.level, verificationLabel: verification.label, verificationBadge: verificationBadge(verification.level) };
    var chainEventsForAnomaly = Array.prototype.map.call(onChainEvents || [], function (ev) {
      return { at: ev.whenText, place: ev.location, kind: ev.eventType || "scan" };
    });
    var anomaly = detectScanAnomaly(chainEventsForAnomaly, place, nowMs);
    var sellerCheck = checkSeller(product.maker, place);
    var extras = { anomaly: anomaly, sellerCheck: sellerCheck };
    function withExtras(level, title, detail, verificationInfo) {
      var out = chainVerdict(level, title, detail, product, chain, checksum, useGtin, serial, verified[3], verificationInfo, extras);
      if (anomaly.flagged && out.level !== "red") { out.detail += " Warning: " + anomaly.reason; }
      return out;
    }
    if (verification.deactivated) {
      return withExtras("red", "Maker deactivated after a claim", "This maker was deactivated after a prefix dispute or a fraud finding. Every product they registered is deactivated too. Do not trust this product.", vinfo);
    }
    if (onChain.deactivated) {
      return withExtras("red", "Deactivated", onChain.deactivatedReason || "This serial was deactivated on chain. Do not use this product.", vinfo);
    }
    if (!verified[3]) {
      return withExtras("red", "Signature does not match", "The signature stored on chain does not recover to the maker. Do not trust this product.", vinfo);
    }
    if (hashChecked && !verified[1]) {
      return withExtras("red", "Record changed", "The off chain record does not match the hash stored on chain. The record was changed after registration. Do not trust it.", vinfo);
    }
    if (onChain.concealedUsed) {
      return withExtras("red", "Already used", "The concealed single use code for this unit was already checked on chain. A genuine unopened pack would show Green on first check.", vinfo);
    }
    var expiry = { expiryStatus: expiryStatus(Number(onChain.expiry), nowMs) };
    if (expiry.expiryStatus.status === "expired") {
      var expiredVerdict = withExtras("red", "Expired", "This product expired " + (expiry.expiryStatus.daysLeft === -1 ? "yesterday" : Math.abs(expiry.expiryStatus.daysLeft) + " days ago") + ". Do not use it, even though the chain record itself checks out.", vinfo);
      expiredVerdict.expiryStatus = expiry.expiryStatus;
      return expiredVerdict;
    }
    if (scanCount > 0) {
      var scanned = applyVerificationLevel("amber", "Scanned before", "This code has been scanned " + scanCount + (scanCount === 1 ? " time" : " times") + " on chain before. That is a warning sign for a copied code.", verification.level);
      if (expiry.expiryStatus.status === "expiring-soon") {
        scanned.detail += " This product expires in " + expiry.expiryStatus.daysLeft + (expiry.expiryStatus.daysLeft === 1 ? " day" : " days") + ", so use it soon.";
      }
      var scannedVerdict = withExtras(scanned.level, scanned.title, scanned.detail, scanned);
      scannedVerdict.expiryStatus = expiry.expiryStatus;
      return scannedVerdict;
    }
    if (!hashChecked) {
      /* v0.8: no off chain record, no full Green. The signature
         checks out, but the product hash was never compared
         against a record, so a changed record would pass. */
      var noRecord = applyVerificationLevel("amber", "Record not available to check", "This serial is registered on Polygon Amoy and the signature checks out, but the off chain birth record for this product could not be fetched, so the product hash was not checked against it. Without that check this product cannot get a full Green. Ask the maker to publish the record, for example to IPFS, and check again.", verification.level);
      var noRecordVerdict = withExtras(noRecord.level, noRecord.title, noRecord.detail, noRecord);
      noRecordVerdict.expiryStatus = expiry.expiryStatus;
      return noRecordVerdict;
    }
    var first = applyVerificationLevel("green", "Authentic, first use", "This serial is registered on Polygon Amoy, the signature checks out, the hash matches the off chain record, the concealed code has not been used, and the on chain scan count is zero.", verification.level);
    if (expiry.expiryStatus.status === "expiring-soon") {
      first = { level: "amber", title: "Expiring soon", detail: first.detail + " This product expires in " + expiry.expiryStatus.daysLeft + (expiry.expiryStatus.daysLeft === 1 ? " day" : " days") + ", so use it soon.", verificationLevel: first.verificationLevel, verificationLabel: first.verificationLabel, verificationBadge: first.verificationBadge };
    }
    var firstVerdict = withExtras(first.level, first.title, first.detail, first);
    firstVerdict.expiryStatus = expiry.expiryStatus;
    return firstVerdict;
  }

  /* v0.3 LIVE verdict. Live is the default, demo is only a test mode.
     Same chain lookup as verdictOnChain, but no demo fallback.
     Not on chain means Red, Not registered on TrueOrigin.
     Chain unreachable means Red, Chain could not be reached, with the
     reason, so a shopper never mistakes a failed lookup for a verdict. */
  async function verdictLive(serial, gtin, place, opts) {
    var v = await verdictOnChain(serial, gtin, place, opts);
    if (v.source === "chain") {
      v.source = "live";
      return v;
    }
    if (v.source === "checksum") {
      v.source = "live";
      return v;
    }
    /* v0.8 offline passes through as its own verdict, not as a
       generic chain failure, so the shopper knows to retry. */
    if (v.offline) {
      v.source = "live";
      return v;
    }
    /* A missing GTIN passes through as its own verdict too.
       The chain was never queried, so it must never be
       reported as Chain could not be reached. */
    if (v.source === "gtin-missing") {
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
    verificationLevels: VERIFICATION_LEVELS,
    verificationLabel: verificationLabel,
    verificationBadge: verificationBadge,
    levelFromMakerInfo: levelFromMakerInfo,
    applyVerificationLevel: applyVerificationLevel,
    lookupMakerVerification: lookupMakerVerification,
    findProduct: findProduct,
    loadExamples: loadExamples,
    verdictFor: verdictFor,
    verdictOnChain: verdictOnChain,
    verdictLive: verdictLive,
    canonicalBirthJson: canonicalBirthJson,
    expiryStatus: expiryStatus,
    expirySoonDays: EXPIRY_SOON_DAYS,
    applyExpiry: applyExpiry,
    parseExpiryToUnix: parseExpiryToUnix,
    detectScanAnomaly: detectScanAnomaly,
    listAuthorisedSellers: listAuthorisedSellers,
    addAuthorisedSeller: addAuthorisedSeller,
    checkSeller: checkSeller,
    sellerRegistryKey: SELLER_KEY,
    isOffline: isOffline,
    setLanguage: setLanguage,
    getLanguage: getLanguage,
    translateTitle: translateTitle,
    localizeVerdict: localizeVerdict,
    clearChainCache: clearChainCache,
    chainCacheStats: function () { return { hits: chainCacheStats.hits, misses: chainCacheStats.misses }; },
    chainCacheTtlMs: CHAIN_CACHE_TTL_MS,
    recordScan: recordScan,
    checkConcealedCode: checkConcealedCode,
    concealedUsedKey: CONCEALED_USED_KEY,
    loadConcealedUsed: loadConcealedUsed,
    setRelayerUrl: setRelayerUrl,
    relayerConfigured: relayerConfigured,
    relayerPost: relayerPost,
    relayerUseConcealed: relayerUseConcealed,
    relayerRecordScan: relayerRecordScan,
    relayerRegisterBatch: relayerRegisterBatch,
    relayerRegisterMaker: relayerRegisterMaker,
    relayerSubmitVerification: relayerSubmitVerification,
    relayerClaimPrefix: relayerClaimPrefix,
    relayerResolveSerial: relayerResolveSerial,
    resolveGtin: resolveGtin,
    knownLiveSerials: KNOWN_LIVE_SERIALS
  };
})(typeof window !== "undefined" ? window : globalThis);
