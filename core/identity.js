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
    result.error = "Could not read this code. Try a serial like HON2026A001 or a full GS1 Digital Link.";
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
    parseSerial: parseSerial
  };
})(typeof window !== "undefined" ? window : globalThis);
