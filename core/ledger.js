/* TrueOrigin demo ledger. Data stays off chain. Hash plus signature only. */
(function (global) {
  "use strict";

  var KEY = "trueorigin_ledger_v1";

  function load() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) { return { records: {}, scans: {}, chain: [] }; }
      var data = JSON.parse(raw);
      if (!data.records) { data.records = {}; }
      if (!data.scans) { data.scans = {}; }
      if (!data.chain) { data.chain = []; }
      return data;
    } catch (e) {
      return { records: {}, scans: {}, chain: [] };
    }
  }

  function save(data) {
    try { global.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage full or blocked, demo continues in memory */ }
  }

  function addRecord(data, record, hash) {
    data.records[record.id] = record;
    var prev = data.chain.length ? data.chain[data.chain.length - 1].hash : "GENESIS";
    var entry = { serial: record.id, hash: hash || "pending", prev: prev, at: new Date().toISOString() };
    data.chain.push(entry);
    save(data);
    return entry;
  }

  function addScan(data, serial, place, kind) {
    if (!data.scans[serial]) { data.scans[serial] = []; }
    var scan = { at: new Date().toISOString(), place: place || "Unknown place", kind: kind || "scan" };
    data.scans[serial].push(scan);
    save(data);
    return scan;
  }

  function getScans(data, serial) {
    return data.scans[serial] || [];
  }

  function getRecord(data, serial) {
    return data.records[serial] || null;
  }

  function exportJSON(data) {
    return JSON.stringify(data, null, 2);
  }

  function reset() {
    try { global.localStorage.removeItem(KEY); } catch (e) {}
    return { records: {}, scans: {}, chain: [] };
  }

  function verifyChain(data) {
    var ok = true;
    var i = 0;
    for (i = 1; i < data.chain.length; i++) {
      if (data.chain[i].prev !== data.chain[i - 1].hash) { ok = false; }
    }
    return { ok: ok, entries: data.chain.length };
  }

  global.TrueOriginLedger = {
    load: load,
    save: save,
    addRecord: addRecord,
    addScan: addScan,
    getScans: getScans,
    getRecord: getRecord,
    exportJSON: exportJSON,
    reset: reset,
    verifyChain: verifyChain,
    key: KEY
  };
})(typeof window !== "undefined" ? window : globalThis);
