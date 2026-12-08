/* TrueOrigin IPFS publishing, v0.8. Birth record JSON published to
   IPFS at registration so a shopper can fetch the off chain record
   without the producer. No account is created by this code: the
   producer supplies their own free tier key, see docs/IPFS.md.
   Runs in the browser and in Node. Uses fetch only, no SDK.
   Pinata free tier: 1 GB storage, pinJSONToIPFS.
   web3.storage free tier: upload a file, returns a CID.
   Both need a key, read from the environment (Node) or from
   localStorage (browser, set by the producer page). With no key,
   publish returns { ok: false, error: "ipfs-no-key" } and the
   caller keeps a local copy instead, see docs/IPFS.md.
   Shoppers fetch by CID from public gateways, no key needed. */
(function (global) {
  "use strict";

  var PINATA_URL = "https://api.pinata.cloud/pinning/pinJSONToIPFS";
  var WEB3STORAGE_URL = "https://api.web3.storage/upload";
  var GATEWAYS = [
    "https://ipfs.io/ipfs/",
    "https://dweb.link/ipfs/",
    "https://w3s.link/ipfs/",
    "https://gateway.pinata.cloud/ipfs/"
  ];

  function envValue(name) {
    try {
      if (typeof process !== "undefined" && process.env && process.env[name]) {
        return process.env[name];
      }
    } catch (e) { /* not Node */ }
    try {
      if (typeof localStorage !== "undefined") {
        return localStorage.getItem("trueorigin_" + name.toLowerCase()) || "";
      }
    } catch (e) { /* storage blocked */ }
    return "";
  }

  function getFetch() {
    if (typeof fetch === "function") { return fetch; }
    return null;
  }

  function isCid(value) {
    var v = String(value || "").trim();
    return /^(bafy|bafk|Qm)[A-Za-z0-9]{20,}$/.test(v);
  }

  function gatewayUrl(cid, gatewayIndex) {
    var base = GATEWAYS[gatewayIndex || 0] || GATEWAYS[0];
    return base + String(cid).trim();
  }

  /* Publish a birth record JSON object to IPFS.
     opts: { provider: "pinata" | "web3storage", pinataJwt, web3storageToken, fetchImpl }
     Keys default to env / localStorage: PINATA_JWT, WEB3STORAGE_TOKEN.
     Returns { ok, cid, gatewayUrl, provider } or { ok: false, error, detail }.
     Never throws for a missing key or a failed upload: the caller
     keeps the local copy and shows the blocker instead. */
  async function publishBirthRecord(record, opts) {
    var o = opts || {};
    var fetchImpl = o.fetchImpl || getFetch();
    if (!fetchImpl) {
      return { ok: false, error: "ipfs-no-fetch", detail: "fetch is not available in this environment, so IPFS upload cannot run." };
    }
    var provider = o.provider || (o.pinataJwt || envValue("PINATA_JWT") ? "pinata" : (o.web3storageToken || envValue("WEB3STORAGE_TOKEN") ? "web3storage" : ""));
    if (!provider) {
      return { ok: false, error: "ipfs-no-key", detail: "No IPFS key is set. Set a free Pinata JWT or a web3.storage token first, see docs/IPFS.md. The record is kept locally instead." };
    }
    var json = typeof record === "string" ? record : JSON.stringify(record);
    try {
      if (provider === "pinata") {
        var jwt = o.pinataJwt || envValue("PINATA_JWT");
        var res = await fetchImpl(PINATA_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + jwt },
          body: JSON.stringify({ pinataContent: JSON.parse(json), pinataMetadata: { name: "trueorigin-birth-record" } })
        });
        var body = null;
        try { body = await res.json(); } catch (e) { body = null; }
        if (!res.ok || !body || !body.IpfsHash) {
          return { ok: false, error: "ipfs-upload-failed", detail: "Pinata answered " + res.status + (body && body.error ? ": " + JSON.stringify(body.error) : ".") };
        }
        return { ok: true, cid: body.IpfsHash, gatewayUrl: gatewayUrl(body.IpfsHash), provider: "pinata" };
      }
      var token = o.web3storageToken || envValue("WEB3STORAGE_TOKEN");
      var res2 = await fetchImpl(WEB3STORAGE_URL, {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", "X-Name": "trueorigin-birth-record.json" },
        body: json
      });
      var body2 = null;
      try { body2 = await res2.json(); } catch (e) { body2 = null; }
      if (!res2.ok || !body2 || !body2.cid) {
        return { ok: false, error: "ipfs-upload-failed", detail: "web3.storage answered " + res2.status + (body2 && body2.message ? ": " + body2.message : ".") };
      }
      return { ok: true, cid: body2.cid, gatewayUrl: gatewayUrl(body2.cid), provider: "web3storage" };
    } catch (e) {
      return { ok: false, error: "ipfs-upload-failed", detail: "IPFS upload failed: " + (e && e.message ? e.message : "network error") };
    }
  }

  /* Fetch a birth record JSON by CID from public gateways, no key.
     Tries each gateway in turn until one answers with JSON.
     Returns { ok, record, gatewayUrl } or { ok: false, error, detail }. */
  async function fetchBirthRecordByCid(cid, opts) {
    var o = opts || {};
    var fetchImpl = o.fetchImpl || getFetch();
    if (!isCid(cid)) {
      return { ok: false, error: "ipfs-bad-cid", detail: "That does not look like an IPFS CID." };
    }
    if (!fetchImpl) {
      return { ok: false, error: "ipfs-no-fetch", detail: "fetch is not available in this environment." };
    }
    var tried = [];
    for (var i = 0; i < GATEWAYS.length; i++) {
      var url = gatewayUrl(cid, i);
      tried.push(url);
      try {
        var res = await fetchImpl(url);
        if (!res.ok) { continue; }
        var record = await res.json();
        return { ok: true, record: record, gatewayUrl: url };
      } catch (e) { /* try the next gateway */ }
    }
    return { ok: false, error: "ipfs-fetch-failed", detail: "No public IPFS gateway answered for this CID. Tried: " + tried.join(", ") };
  }

  /* Free for a start, v0.9. publishBirthRecordFree tries, in order:
     1. IPFS with a free Pinata JWT or web3.storage token, when the
        producer has one, permanent public copy, see docs/IPFS.md.
     2. The relayer store, free, no key, no account, when a relayer
        URL is given. The record is hosted free on Cloudflare
        Workers KV, it is NOT IPFS, and the result says so plainly.
     3. Nothing uploaded, with a plain error, when neither a key
        nor a relayer URL is available. The caller keeps the record
        as a downloadable JSON the shopper can fetch from the site,
        and the limit is stated on the page, never claimed as IPFS.
     Returns { ok, cid, gatewayUrl, provider } for IPFS, or
     { ok, hash, url, storage: "relayer" } for the relayer, or
     { ok: false, error, detail } when nothing could be published. */
  async function publishBirthRecordFree(record, opts) {
    var o = opts || {};
    var fetchImpl = o.fetchImpl || getFetch();
    var hasKey = !!(o.pinataJwt || o.web3storageToken || envValue("PINATA_JWT") || envValue("WEB3STORAGE_TOKEN"));
    if (hasKey) {
      var res = await publishBirthRecord(record, o);
      if (res.ok) { res.storage = "ipfs"; }
      return res;
    }
    var relayerUrl = String(o.relayerUrl || "").replace(/\/+$/, "");
    if (!relayerUrl) {
      return { ok: false, error: "ipfs-no-key-no-relayer", detail: "No free IPFS key is set and no relayer URL is set, so the record was not published anywhere. Download the record as JSON and keep it safe, or set a free Pinata JWT or web3.storage token, or set the relayer URL, and press Publish again. This record is NOT on IPFS." };
    }
    if (!fetchImpl) {
      return { ok: false, error: "ipfs-no-fetch", detail: "fetch is not available in this environment, so the free relayer publish cannot run." };
    }
    var pub = {};
    for (var k in record) { if (k !== "concealedCodes" && k !== "concealedCode") { pub[k] = record[k]; } }
    try {
      var r = await fetchImpl(relayerUrl + "/publish-record", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ record: pub, hash: o.hash || pub.productHash || "" })
      });
      var body = null;
      try { body = await r.json(); } catch (e) { body = null; }
      if (!r.ok || !body || !body.ok) {
        return { ok: false, error: "relayer-publish-failed", detail: "The free relayer store answered " + r.status + (body && body.detail ? ": " + body.detail : ".") + " The record was not published. Download it as JSON and keep it safe." };
      }
      return { ok: true, hash: body.hash, url: relayerUrl + body.url, storage: "relayer", note: body.note || "Stored free in the relayer store, NOT on IPFS." };
    } catch (e) {
      return { ok: false, error: "relayer-publish-failed", detail: "The free relayer publish failed: " + (e && e.message ? e.message : "network error") + ". Download the record as JSON and keep it safe." };
    }
  }

  /* Fetch a birth record from the free relayer store by hash.
     No key, no account. Returns { ok, record } or an error. */
  async function fetchBirthRecordFromRelayer(relayerUrl, hash, opts) {
    var o = opts || {};
    var fetchImpl = o.fetchImpl || getFetch();
    if (!fetchImpl) { return { ok: false, error: "ipfs-no-fetch", detail: "fetch is not available in this environment." }; }
    var url = String(relayerUrl || "").replace(/\/+$/, "") + "/record/" + String(hash || "").trim();
    try {
      var res = await fetchImpl(url);
      var body = null;
      try { body = await res.json(); } catch (e) { body = null; }
      if (!res.ok || !body || !body.record) {
        return { ok: false, error: "relayer-record-not-found", detail: "No birth record with that hash is in the free relayer store." };
      }
      return { ok: true, record: body.record, url: url, storage: "relayer" };
    } catch (e) {
      return { ok: false, error: "relayer-record-failed", detail: "The free relayer store could not be reached: " + (e && e.message ? e.message : "network error") };
    }
  }

  /* Local fallback when no IPFS key is set: keep the record in this
     browser so the producer can download it and publish it later.
     Returns the localStorage key used, or null when storage is blocked. */
  function saveLocalFallback(record) {
    try {
      if (typeof localStorage === "undefined") { return null; }
      var key = "trueorigin_ipfs_pending_" + Date.now();
      localStorage.setItem(key, JSON.stringify(record));
      return key;
    } catch (e) { return null; }
  }

  var api = {
    pinataUrl: PINATA_URL,
    web3storageUrl: WEB3STORAGE_URL,
    gateways: GATEWAYS,
    isCid: isCid,
    gatewayUrl: gatewayUrl,
    publishBirthRecord: publishBirthRecord,
    publishBirthRecordFree: publishBirthRecordFree,
    fetchBirthRecordFromRelayer: fetchBirthRecordFromRelayer,
    fetchBirthRecordByCid: fetchBirthRecordByCid,
    saveLocalFallback: saveLocalFallback,
    envValue: envValue
  };

  if (typeof module !== "undefined" && module.exports) { module.exports = api; }
  global.TrueOriginIpfs = api;
})(typeof window !== "undefined" ? window : globalThis);
