/* TrueOrigin identity logic. No backend. Runs in the browser. */
(function (global) {
  "use strict";

  function gtinCheckDigit(first13) {
    var total = 0;
    var i = 0;
    var d = 0;
    for (i = 0; i < first13.length; i++) {
      d = parseInt(first13[first13.length - 1 - i], 10);
      total += (i % 2 === 0) ? d * 3 : d;
    }
    return String((10 - (total % 10)) % 10);
  }

  function validateGTIN(gtin) {
    if (typeof gtin !== "string") { return false; }
    if (!/^[0-9]{14}$/.test(gtin)) { return false; }
    return gtinCheckDigit(gtin.slice(0, 13)) === gtin.slice(13);
  }

  function parseDigitalLink(input) {
    var text = String(input || "").trim();
    var result = { raw: text, gtin: null, serial: null, valid: false, error: null };
    if (!text) { result.error = "Enter a serial or a GS1 Digital Link."; return result; }
    var m = text.match(/\/01\/([0-9]{14})(?:\/21\/([A-Za-z0-9]+))?/);
    if (m) {
      result.gtin = m[1];
      result.serial = m[2] || null;
      result.valid = validateGTIN(result.gtin);
      if (!result.valid) { result.error = "GTIN check digit does not match."; }
      return result;
    }
    var m2 = text.match(/^([0-9]{14})[:\/]([A-Za-z0-9]+)$/);
    if (m2) {
      result.gtin = m2[1];
      result.serial = m2[2];
      result.valid = validateGTIN(result.gtin);
      if (!result.valid) { result.error = "GTIN check digit does not match."; }
      return result;
    }
    if (/^[A-Za-z0-9]{6,24}$/.test(text)) {
      result.serial = text.toUpperCase();
      result.valid = true;
      return result;
    }
    result.error = "Could not read this code. Try a serial like TSTEHONEPVB06A96IBR31JMN or a full GS1 Digital Link.";
    return result;
  }

  function formatDigitalLink(gtin, serial) {
    return "https://id.gs1.org/01/" + gtin + "/21/" + serial;
  }

  function generateSerial(prefix) {
    var chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    var out = "";
    var bytes = new Uint8Array(6);
    var i = 0;
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(bytes);
    } else {
      for (i = 0; i < bytes.length; i++) { bytes[i] = Math.floor(Math.random() * 256); }
    }
    for (i = 0; i < bytes.length; i++) { out += chars[bytes[i] % chars.length]; }
    return String(prefix || "TRU").toUpperCase() + out;
  }

  function generateSerials(prefix, count, startIndex) {
    var list = [];
    var i = 0;
    var n = parseInt(count, 10) || 10;
    var base = parseInt(startIndex, 10) || 1;
    for (i = 0; i < n; i++) {
      var num = String(base + i).padStart(3, "0");
      list.push(String(prefix || "TRU").toUpperCase() + num + generateSerial("").slice(3, 6));
    }
    return list;
  }

  function sha256Hex(text) {
    if (global.crypto && global.crypto.subtle && global.crypto.subtle.digest) {
      return global.crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text))).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ("0" + b.toString(16)).slice(-2);
        }).join("");
      });
    }
    var hash = 0;
    var i = 0;
    var s = String(text);
    for (i = 0; i < s.length; i++) { hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0; }
    return Promise.resolve("demo" + Math.abs(hash).toString(16));
  }

  function createBirthRecord(input) {
    return {
      id: input.serial,
      gtin: input.gtin || null,
      link: input.gtin ? formatDigitalLink(input.gtin, input.serial) : null,
      product: input.product || "",
      maker: input.maker || "",
      makerLocation: input.makerLocation || "",
      batch: input.batch || "",
      produced: input.produced || "",
      expiry: input.expiry || "",
      labResult: input.labResult || "",
      certificates: input.certificates || [],
      createdAt: new Date().toISOString()
    };
  }

  /* Wallet style serials, v0.2.
     A serial is one string, 24 characters, no separators in storage:
     4 company prefix plus 4 product prefix plus 12 random plus 4 checksum.
     Company prefix is fixed per company at maker onboarding, e.g. SUNR.
     Product prefix is fixed per product and tied to the GTIN, e.g. HONE.
     Random part uses crypto random values from the full alphanumeric
     set, A to Z plus 0 to 9, 36 characters, so 36 to the power 12
     combinations exist per company plus product prefix, which is
     4738381338321616896, about 4.7 quintillion, about 4 times larger
     than the old 32 character set, effectively never runs out.
     Checksum is the first 4 bytes of the SHA 256 hash of company plus
     product plus random part, each byte mapped into the same 36
     character set. A typo or a forged random part fails the checksum,
     so a serial is verifiable locally, before any ledger lookup. */
  var SERIAL_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  var SERIAL_SET = /^[A-Z0-9]+$/;
  var WALLET_SERIAL_LENGTH = 24;

  function normalizePrefix(value) {
    var text = String(value || "").trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(text)) { throw new Error("Prefix must be exactly 4 letters A to Z."); }
    return text;
  }

  function randomSerialChars(count) {
    var bytes = new Uint8Array(count);
    var i = 0;
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(bytes);
    } else {
      for (i = 0; i < bytes.length; i++) { bytes[i] = Math.floor(Math.random() * 256); }
    }
    var out = "";
    for (i = 0; i < bytes.length; i++) { out += SERIAL_CHARS[bytes[i] % SERIAL_CHARS.length]; }
    return out;
  }

  function sha256Bytes(text) {
    if (global.crypto && global.crypto.subtle && global.crypto.subtle.digest) {
      return global.crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text))).then(function (buf) {
        return new Uint8Array(buf);
      });
    }
    return Promise.reject(new Error("SHA-256 is not available in this environment."));
  }

  function computeChecksum(companyPrefix, productPrefix, randomPart) {
    var company;
    var product;
    try {
      company = normalizePrefix(companyPrefix);
      product = normalizePrefix(productPrefix);
    } catch (e) {
      return Promise.reject(e);
    }
    var random = String(randomPart || "").trim().toUpperCase();
    if (random.length !== 12 || !SERIAL_SET.test(random)) {
      return Promise.reject(new Error("Random part must be 12 characters from the serial set."));
    }
    return sha256Bytes(company + product + random).then(function (hash) {
      var out = "";
      var i = 0;
      for (i = 0; i < 4; i++) { out += SERIAL_CHARS[hash[i] % SERIAL_CHARS.length]; }
      return out;
    });
  }

  function generateWalletSerial(companyPrefix, productPrefix) {
    var company;
    var product;
    try {
      company = normalizePrefix(companyPrefix);
      product = normalizePrefix(productPrefix);
    } catch (e) {
      return Promise.reject(e);
    }
    var random = randomSerialChars(12);
    return computeChecksum(company, product, random).then(function (checksum) {
      return company + product + random + checksum;
    });
  }

  function generateWalletSerials(companyPrefix, productPrefix, count) {
    var n = parseInt(count, 10) || 10;
    var seen = {};
    var results = [];
    function round() {
      var need = n - results.length;
      if (need <= 0) { return Promise.resolve(results); }
      var jobs = [];
      var i = 0;
      for (i = 0; i < need; i++) { jobs.push(generateWalletSerial(companyPrefix, productPrefix)); }
      return Promise.all(jobs).then(function (made) {
        for (var j = 0; j < made.length; j++) {
          if (!seen[made[j]]) { seen[made[j]] = true; results.push(made[j]); }
        }
        return round();
      });
    }
    return round();
  }

  function splitWalletSerial(text) {
    if (typeof text !== "string" || text.length !== WALLET_SERIAL_LENGTH) { return null; }
    // First 8 characters are the company and product prefixes, plain
    // letters A to Z. Last 16 characters, random plus checksum, must
    // come from the full alphanumeric serial set, A to Z plus 0 to 9.
    if (!/^[A-Z]{8}[A-Z0-9]{16}$/.test(text)) { return null; }
    return {
      serial: text,
      format: "wallet",
      company: text.slice(0, 4),
      product: text.slice(4, 8),
      random: text.slice(8, 20),
      checksum: text.slice(20, 24),
      checksumValid: null,
      hasChecksum: true
    };
  }

  function verifySerialChecksum(serial) {
    var text = String(serial || "").trim().toUpperCase();
    var parsed = splitWalletSerial(text);
    if (!parsed) {
      return Promise.resolve({
        serial: text,
        format: "legacy",
        company: null,
        product: null,
        random: null,
        checksum: null,
        checksumValid: false,
        hasChecksum: false,
        note: "Not a wallet style serial. Verify by ledger lookup only."
      });
    }
    return computeChecksum(parsed.company, parsed.product, parsed.random).then(function (expected) {
      parsed.checksumValid = (expected === parsed.checksum);
      return parsed;
    });
  }

  function parseSerial(input) {
    var text = String(input || "").trim().toUpperCase();
    if (splitWalletSerial(text)) { return verifySerialChecksum(text); }
    if (/^[A-Za-z0-9]{6,24}$/.test(text)) {
      return Promise.resolve({
        serial: text,
        format: "legacy",
        company: null,
        product: null,
        random: null,
        checksum: null,
        checksumValid: false,
        hasChecksum: false,
        note: "Legacy serial, no checksum. Verify by ledger lookup only."
      });
    }
    return Promise.resolve({
      serial: text,
      format: "unknown",
      company: null,
      product: null,
      random: null,
      checksum: null,
      checksumValid: false,
      hasChecksum: false,
      note: "Serial is not in a known format."
    });
  }

  /* Pack types, v0.5, extended v0.9 to cover every common product
     form. One public QR plus one concealed single use code per
     unit. Where the concealed code lives depends on the pack,
     because a bottle has no box to hide a code inside, and a
     loose product sold by weight has no pack at all.
     concealedInPack is true when the code hides inside a sealed
     pack or under a cap or lid. It is false when the code hides
     on the unit itself under a scratch panel, or on the sales
     receipt or weigh label given at purchase, and then the
     fallback field says so plainly. No type pretends a loose
     product can hide a code inside a pack it does not have.
     The three original types keep their ids, box, bottle_cap and
     label_scratch, so old records still read. A product that fits
     none of these types uses label_scratch, a scratch panel sticks
     to almost any unit, and the producer says so in the record. */
  var PACK_TYPES = {
    box: {
      id: "box",
      label: "Box",
      placement: "Inside the pack, under a seal",
      publicQr: "On the outside of the box",
      concealedLocation: "Inside the pack, under the seal",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the outside of the box. Print the concealed code on a slip inside the pack, under the seal. Do not print the concealed code where it can be seen before the pack is opened.",
      shopperInstruction: "Open the pack. The concealed code is inside, under the seal."
    },
    bottle_cap: {
      id: "bottle_cap",
      label: "Bottle cap",
      placement: "Under the cap",
      publicQr: "On the bottle label",
      concealedLocation: "Under the cap",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the bottle label. Print the concealed code inside the cap, or under the cap seal. Do not print the concealed code on the label or anywhere it can be seen before the bottle is opened.",
      shopperInstruction: "Open the bottle. The concealed code is under the cap."
    },
    label_scratch: {
      id: "label_scratch",
      label: "Label scratch",
      placement: "On the label, under a scratch layer",
      publicQr: "On the label, next to the scratch panel",
      concealedLocation: "On the label, under a scratch layer",
      concealedInPack: false,
      fallback: "scratch panel on the label, it sticks to almost any unit",
      factoryInstruction: "Print the public QR on the label. Print the concealed code on the label and cover it with a silver scratch layer. Do not leave the concealed code uncovered.",
      shopperInstruction: "Scratch off the silver panel on the label. The concealed code is underneath."
    },
    sachet: {
      id: "sachet",
      label: "Sachet and pouch",
      placement: "Inside the sachet, under the seal",
      publicQr: "On the outside of the sachet",
      concealedLocation: "Inside the sachet, under the seal",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the outside of the sachet. Print the concealed code on the inner layer or on a slip inside the sachet, under the seal. Do not print the concealed code where it can be seen before the sachet is torn open.",
      shopperInstruction: "Tear the sachet open. The concealed code is inside, under the seal."
    },
    sealed_bag: {
      id: "sealed_bag",
      label: "Sealed bag",
      placement: "Inside the bag, under the seal",
      publicQr: "On the outside of the bag",
      concealedLocation: "Inside the bag, under the seal",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the outside of the bag. Print the concealed code on a slip inside the bag, under the seal. Do not print the concealed code where it can be seen before the bag is opened.",
      shopperInstruction: "Open the bag. The concealed code is inside, under the seal."
    },
    can: {
      id: "can",
      label: "Can",
      placement: "Inside the lid, under the pull tab",
      publicQr: "On the side of the can",
      concealedLocation: "Inside the lid, under the pull tab",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the side of the can. Print the concealed code inside the lid, under the pull tab. Do not print the concealed code on the outside of the can.",
      shopperInstruction: "Open the can. The concealed code is inside the lid, under the pull tab."
    },
    jar_tub: {
      id: "jar_tub",
      label: "Jar and tub",
      placement: "Inside the lid",
      publicQr: "On the side label of the jar or tub",
      concealedLocation: "Inside the lid",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the side label. Print the concealed code inside the lid. Do not print the concealed code on the label or anywhere it can be seen before the lid is removed.",
      shopperInstruction: "Take the lid off. The concealed code is inside the lid."
    },
    tube: {
      id: "tube",
      label: "Tube",
      placement: "Under the cap, inside the sealed crimp",
      publicQr: "On the body of the tube",
      concealedLocation: "Under the cap, inside the sealed crimp",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the body of the tube. Print the concealed code inside the cap, or inside the sealed crimp end. Do not print the concealed code on the body where it can be seen before the tube is opened.",
      shopperInstruction: "Open the tube. The concealed code is under the cap, inside the sealed crimp."
    },
    blister_pack: {
      id: "blister_pack",
      label: "Blister pack",
      placement: "On the inner foil backing, under a blister",
      publicQr: "On the outer backing or carton",
      concealedLocation: "On the inner foil backing, under a blister",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the outer backing or carton. Print the concealed code on the inner foil backing, under a blister, so it is only visible when that blister is pushed out or the backing is peeled.",
      shopperInstruction: "Push out a blister or peel the backing. The concealed code is on the inner foil, under a blister."
    },
    carton_drink: {
      id: "carton_drink",
      label: "Drink carton, Tetra Pak style",
      placement: "Inside the top seal, under the cap",
      publicQr: "On the side of the carton",
      concealedLocation: "Inside the top seal, under the cap",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the side of the carton. Print the concealed code inside the top seal, or under the cap where the carton has one. Do not print the concealed code where it can be seen before the carton is opened.",
      shopperInstruction: "Open the carton. The concealed code is inside the top seal, under the cap."
    },
    vial_ampoule: {
      id: "vial_ampoule",
      label: "Vial and ampoule",
      placement: "On the label, under a scratch layer",
      publicQr: "On the vial label",
      concealedLocation: "On the label, under a scratch layer",
      concealedInPack: false,
      fallback: "scratch panel on the label, a vial or ampoule has no box to hide a code inside",
      factoryInstruction: "Print the public QR on the vial label. A vial or ampoule has no box to hide a code inside, so print the concealed code on the label and cover it with a silver scratch layer, or on a tamper evident tag tied to the vial neck. Do not leave the concealed code uncovered.",
      shopperInstruction: "Scratch off the silver panel on the label. The concealed code is underneath. A vial has no box, so the code lives on the label, not inside a pack."
    },
    drum_bulk: {
      id: "drum_bulk",
      label: "Drum and bulk container",
      placement: "Inside the lid seal, on a sealed tag at the bung",
      publicQr: "On the side of the drum",
      concealedLocation: "Inside the lid seal, on a sealed tag at the bung",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the side of the drum. Print the concealed code inside the lid seal, or on a sealed tag wired to the bung, so it is only visible when the drum is opened. Do not print the concealed code on the outside of the drum.",
      shopperInstruction: "Open the drum. The concealed code is inside the lid seal, on the sealed tag at the bung."
    },
    loose_bulk: {
      id: "loose_bulk",
      label: "Loose and bulk, sold by weight",
      placement: "On the sales receipt or weigh label given at purchase",
      publicQr: "On the shelf or bin sign",
      concealedLocation: "On the sales receipt or weigh label given at purchase, not inside a pack",
      concealedInPack: false,
      fallback: "sales receipt or weigh label given at purchase, a loose product has no pack to hide a code inside",
      factoryInstruction: "A loose product has no pack to hide a code inside, so do not pretend otherwise. Print the public QR on the shelf or bin sign. Print the concealed code only on the sales receipt or weigh label, given to the buyer at the point of sale, never on the bin where anyone can read it. Check the first use at the point of sale, so a code cannot be copied from a receipt left behind.",
      shopperInstruction: "There is no pack to open. The concealed code is on your sales receipt or weigh label, given to you at purchase. Enter it before you leave the shop, and keep the receipt."
    },
    refill: {
      id: "refill",
      label: "Refill",
      placement: "Inside the refill pouch, under the seal, or on the sales receipt when you refill your own container",
      publicQr: "On the refill pouch, or on the refill station sign",
      concealedLocation: "Inside the refill pouch, under the seal, or on the sales receipt when you refill your own container",
      concealedInPack: true,
      fallback: "sales receipt when you refill your own container, your own container has no pack to hide a code inside",
      factoryInstruction: "Print the public QR on the refill pouch, or on the refill station sign. For a refill pouch, print the concealed code inside the pouch, under the seal. When a shopper refills their own container, print the concealed code only on the sales receipt given at the point of sale, and check the first use there.",
      shopperInstruction: "If you bought a refill pouch, open it, the code is inside under the seal. If you refilled your own container, the code is on your sales receipt. Enter it before you leave the shop."
    },
    foil_wrapped: {
      id: "foil_wrapped",
      label: "Foil wrapped",
      placement: "Inside the wrapper, under the foil",
      publicQr: "On the outside of the wrapper",
      concealedLocation: "Inside the wrapper, under the foil",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the outside of the wrapper. Print the concealed code inside the wrapper, under the foil. Do not print the concealed code where it can be seen before the wrapper is opened.",
      shopperInstruction: "Unwrap the product. The concealed code is inside, under the foil."
    },
    aerosol: {
      id: "aerosol",
      label: "Aerosol and spray can",
      placement: "Under the cap",
      publicQr: "On the body of the can",
      concealedLocation: "Under the cap",
      concealedInPack: true,
      fallback: "",
      factoryInstruction: "Print the public QR on the body of the can. Print the concealed code under the cap. Do not print the concealed code on the body where it can be seen before the cap is removed.",
      shopperInstruction: "Take the cap off. The concealed code is under the cap."
    }
  };

  function packTypeInfo(id) {
    var key = String(id || "").trim().toLowerCase();
    if (!key) { return PACK_TYPES.box; }
    if (PACK_TYPES[key]) { return PACK_TYPES[key]; }
    return null;
  }

  function isValidPackType(id) {
    return !!PACK_TYPES[String(id || "").trim().toLowerCase()];
  }

  /* Concealed single use code, v0.5. Eight characters from the same
     full alphanumeric set as the serials, so 36 to the power 8
     combinations, about 2.8 trillion per serial. The code itself is
     never stored on chain in v0.5. Only its SHA 256 hash, bound to
     the serial, is kept in the producer record, so a shopper check
     can verify the code locally by hash without revealing the code
     to anyone who only has the hash. */
  var CONCEALED_CODE_LENGTH = 8;

  function generateConcealedCode() {
    return randomSerialChars(CONCEALED_CODE_LENGTH);
  }

  function generateConcealedCodes(count) {
    var n = parseInt(count, 10) || 10;
    var seen = {};
    var out = [];
    var guard = 0;
    while (out.length < n && guard < n * 20 + 20) {
      guard += 1;
      var code = generateConcealedCode();
      if (!seen[code]) { seen[code] = true; out.push(code); }
    }
    return out;
  }

  function concealedCodeHash(serial, code) {
    var s = String(serial || "").trim().toUpperCase();
    var c = String(code || "").trim().toUpperCase();
    if (!s || c.length !== CONCEALED_CODE_LENGTH || !SERIAL_SET.test(c)) {
      return Promise.reject(new Error("Concealed code must be 8 characters, A to Z plus 0 to 9."));
    }
    return sha256Hex(s + "|" + c);
  }

  function verifyConcealedCode(serial, code, expectedHash) {
    var c = String(code || "").trim().toUpperCase();
    if (c.length !== CONCEALED_CODE_LENGTH || !SERIAL_SET.test(c)) {
      return Promise.resolve(false);
    }
    if (!expectedHash) { return Promise.resolve(null); }
    return concealedCodeHash(serial, c).then(function (hash) {
      return hash === String(expectedHash).toLowerCase();
    });
  }

  /* Batch validation, v0.8. All or nothing: every unit is checked
     off chain before anything is signed or submitted, and the
     caller gets one error per bad unit, so a bad batch is never
     half registered. Checks: GTIN check digit, both prefixes,
     expiry in the future, count 1 to 20 (the v0.4 contract reverts
     a batch over 20), serials unique with valid checksums,
     concealed codes unique and 8 characters. Returns
     { ok, errors: [{ unit, serial, error }] }. Async because the
     serial checksum is a SHA 256 hash. */
  var MAX_BATCH_SIZE = 20;

  async function validateBatch(input) {
    var errors = [];
    var gtin = String((input && input.gtin) || "").trim();
    var companyPrefix = String((input && input.companyPrefix) || "").trim().toUpperCase();
    var productPrefix = String((input && input.productPrefix) || "").trim().toUpperCase();
    var serials = (input && input.serials) || [];
    var concealedCodes = (input && input.concealedCodes) || [];
    var expiryText = String((input && input.expiry) || "").trim();
    if (!validateGTIN(gtin)) { errors.push({ unit: 0, serial: "", error: "GTIN check digit does not match." }); }
    if (!/^[A-Z]{4}$/.test(companyPrefix)) { errors.push({ unit: 0, serial: "", error: "Company prefix must be exactly 4 letters, A to Z." }); }
    if (!/^[A-Z]{4}$/.test(productPrefix)) { errors.push({ unit: 0, serial: "", error: "Product prefix must be exactly 4 letters, A to Z." }); }
    var expiryMs = Date.parse(expiryText);
    if (!expiryMs || isNaN(expiryMs)) { errors.push({ unit: 0, serial: "", error: "Expiry date could not be read." }); }
    else if (expiryMs <= Date.now()) { errors.push({ unit: 0, serial: "", error: "Expiry date must be in the future." }); }
    if (!serials.length) { errors.push({ unit: 0, serial: "", error: "Batch has no serials." }); }
    if (serials.length > MAX_BATCH_SIZE) { errors.push({ unit: 0, serial: "", error: "Batch has " + serials.length + " units, the contract allows at most " + MAX_BATCH_SIZE + " per batch. Split it into smaller batches." }); }
    var seenSerials = {};
    var seenCodes = {};
    var checks = await Promise.all(serials.map(function (s) { return verifySerialChecksum(s); }));
    for (var i = 0; i < serials.length; i++) {
      var unit = i + 1;
      var s = String(serials[i] || "").trim().toUpperCase();
      if (!s) { errors.push({ unit: unit, serial: s, error: "Serial is empty." }); continue; }
      if (seenSerials[s]) { errors.push({ unit: unit, serial: s, error: "Duplicate serial in this batch." }); }
      seenSerials[s] = true;
      if (!checks[i] || checks[i].checksumValid !== true) { errors.push({ unit: unit, serial: s, error: "Serial checksum does not match." }); }
      var code = String(concealedCodes[i] || "").trim().toUpperCase();
      if (concealedCodes.length) {
        if (code.length !== CONCEALED_CODE_LENGTH || !SERIAL_SET.test(code)) { errors.push({ unit: unit, serial: s, error: "Concealed code must be 8 characters, A to Z plus 0 to 9." }); }
        else if (seenCodes[code]) { errors.push({ unit: unit, serial: s, error: "Duplicate concealed code in this batch." }); }
        else { seenCodes[code] = true; }
      }
    }
    return { ok: errors.length === 0, errors: errors };
  }

  /* Passphrase encryption for the concealed codes export, v0.8.
     AES-GCM with a PBKDF2 key, 100,000 rounds, random salt and IV.
     The plaintext never leaves the browser unencrypted in the
     download. Decrypt needs the same passphrase. Uses WebCrypto,
     available in browsers and in Node 19 and later. Returns
     { version: 1, kdf, salt, iv, data } base64, or throws when
     WebCrypto is missing. */
  function subtleCrypto() {
    if (global.crypto && global.crypto.subtle) { return global.crypto.subtle; }
    return null;
  }
  function b64encode(bytes) {
    var bin = "";
    var i = 0;
    for (i = 0; i < bytes.length; i++) { bin += String.fromCharCode(bytes[i]); }
    if (typeof btoa === "function") { return btoa(bin); }
    return Buffer.from(bin, "binary").toString("base64");
  }
  function b64decode(text) {
    if (typeof atob === "function") {
      var bin = atob(text);
      var out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) { out[i] = bin.charCodeAt(i); }
      return out;
    }
    return new Uint8Array(Buffer.from(text, "base64"));
  }
  async function encryptJsonWithPassphrase(obj, passphrase) {
    var subtle = subtleCrypto();
    if (!subtle) { throw new Error("WebCrypto is not available in this environment, so the export cannot be encrypted."); }
    if (!passphrase || String(passphrase).length < 8) { throw new Error("Choose a passphrase of at least 8 characters to encrypt the concealed codes."); }
    var salt = new Uint8Array(16);
    var iv = new Uint8Array(12);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(salt);
      global.crypto.getRandomValues(iv);
    } else {
      throw new Error("Secure random values are not available in this environment.");
    }
    var key = await subtle.importKey("raw", new TextEncoder().encode(String(passphrase)), "PBKDF2", false, ["deriveKey"]);
    var aesKey = await subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: 100000, hash: "SHA-256" }, key, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    var cipher = await subtle.encrypt({ name: "AES-GCM", iv: iv }, aesKey, new TextEncoder().encode(JSON.stringify(obj)));
    return { version: 1, kdf: "PBKDF2-SHA256-100000", cipher: "AES-GCM-256", salt: b64encode(salt), iv: b64encode(iv), data: b64encode(new Uint8Array(cipher)) };
  }
  async function decryptJsonWithPassphrase(pack, passphrase) {
    var subtle = subtleCrypto();
    if (!subtle) { throw new Error("WebCrypto is not available in this environment."); }
    if (!pack || pack.version !== 1) { throw new Error("This file is not a TrueOrigin encrypted export."); }
    var key = await subtle.importKey("raw", new TextEncoder().encode(String(passphrase)), "PBKDF2", false, ["deriveKey"]);
    var aesKey = await subtle.deriveKey({ name: "PBKDF2", salt: b64decode(pack.salt), iterations: 100000, hash: "SHA-256" }, key, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    var plain = await subtle.decrypt({ name: "AES-GCM", iv: b64decode(pack.iv) }, aesKey, b64decode(pack.data));
    return JSON.parse(new TextDecoder().decode(plain));
  }

  global.TrueOriginIdentity = {
    gtinCheckDigit: gtinCheckDigit,
    validateGTIN: validateGTIN,
    parseDigitalLink: parseDigitalLink,
    formatDigitalLink: formatDigitalLink,
    generateSerial: generateSerial,
    generateSerials: generateSerials,
    sha256Hex: sha256Hex,
    createBirthRecord: createBirthRecord,
    serialChars: SERIAL_CHARS,
    walletSerialLength: WALLET_SERIAL_LENGTH,
    computeChecksum: computeChecksum,
    generateWalletSerial: generateWalletSerial,
    generateWalletSerials: generateWalletSerials,
    verifySerialChecksum: verifySerialChecksum,
    parseSerial: parseSerial,
    packTypes: PACK_TYPES,
    packTypeInfo: packTypeInfo,
    isValidPackType: isValidPackType,
    concealedCodeLength: CONCEALED_CODE_LENGTH,
    generateConcealedCode: generateConcealedCode,
    generateConcealedCodes: generateConcealedCodes,
    concealedCodeHash: concealedCodeHash,
    verifyConcealedCode: verifyConcealedCode,
    maxBatchSize: MAX_BATCH_SIZE,
    validateBatch: validateBatch,
    encryptJsonWithPassphrase: encryptJsonWithPassphrase,
    decryptJsonWithPassphrase: decryptJsonWithPassphrase
  };
})(typeof window !== "undefined" ? window : globalThis);
