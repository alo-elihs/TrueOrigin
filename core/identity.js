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
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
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

  global.TrueOriginIdentity = {
    gtinCheckDigit: gtinCheckDigit,
    validateGTIN: validateGTIN,
    parseDigitalLink: parseDigitalLink,
    formatDigitalLink: formatDigitalLink,
    generateSerial: generateSerial,
    generateSerials: generateSerials,
    sha256Hex: sha256Hex,
    createBirthRecord: createBirthRecord
  };
})(typeof window !== "undefined" ? window : globalThis);
