/* TrueOrigin translations, v0.8. One JSON file per language in
   i18n/, English is the fallback. No paid translation service,
   no IP address lookup: the country and language are chosen by
   the user, never assumed. The browser language is only a first
   guess, and the manual selector on the scan and producer pages
   always wins. To add a new country language, add one file,
   i18n/<code>.json, with every key in REQUIRED_KEYS, add the
   code to SUPPORTED below, and the tests in test/i18n.mjs will
   check it. A missing key falls back to English, never to a
   blank, and never to a rejection. */
(function (global) {
  "use strict";

  var FALLBACK = "en";
  var SUPPORTED = {
    en: { name: "English", native: "English", dir: "ltr" },
    fr: { name: "French", native: "Français", dir: "ltr" },
    es: { name: "Spanish", native: "Español", dir: "ltr" },
    ar: { name: "Arabic", native: "العربية", dir: "rtl" },
    pt: { name: "Portuguese", native: "Português", dir: "ltr" },
    zh: { name: "Chinese", native: "中文", dir: "ltr" },
    hi: { name: "Hindi", native: "हिन्दी", dir: "ltr" },
    ru: { name: "Russian", native: "Русский", dir: "ltr" },
    de: { name: "German", native: "Deutsch", dir: "ltr" },
    sw: { name: "Swahili", native: "Kiswahili", dir: "ltr" }
  };

  /* Every language file must have every one of these keys, with a
     non empty string. The tests check that. */
  var REQUIRED_KEYS = [
    "colorGreen", "colorAmber", "colorRed",
    "authenticFirstUse", "scannedBefore", "alreadyUsed", "deactivated",
    "notFound", "notRegistered", "chainUnreachable", "checksumMismatch",
    "signatureMismatch", "recordChanged", "unverifiedProducer",
    "pendingVerification", "makerDeactivated", "expired", "expiringSoon",
    "recordNotAvailable", "offline", "cannotVerifyConcealed",
    "detailAuthentic", "detailScannedBefore", "detailNotRegistered",
    "detailExpired", "detailExpiringSoon", "detailRecordNotAvailable",
    "detailOffline", "detailCannotVerifyConcealed",
    "scanTitle", "scanSubtitle", "cameraButton", "stopCamera",
    "typeCode", "placeLabel", "modeLive", "modeTest", "checkButton",
    "demoButton", "coloursTitle",
    "producerTitle", "connectWallet", "registerMakerTitle",
    "verifyCompanyTitle", "fillProductTitle", "registerBatchButton",
    "registerRelayerButton", "printLabelsButton", "downloadRecordButton",
    "publishIpfsButton", "addSellerButton",
    "languageLabel", "backHome", "warningCopied"
  ];

  var store = {};
  var currentLanguage = FALLBACK;
  var basePath = "i18n/";

  function normalizeLang(tag) {
    var t = String(tag || "").trim().toLowerCase().replace(/_/g, "-");
    if (!t) { return FALLBACK; }
    var base = t.split("-")[0];
    if (SUPPORTED[base]) { return base; }
    /* Chinese variants: zh-hans, zh-hant, zh-tw, zh-hk all map to zh. */
    if (base === "zh") { return "zh"; }
    return FALLBACK;
  }

  function isSupported(lang) { return !!SUPPORTED[normalizeLang(lang)]; }

  function detectLanguage() {
    try {
      if (typeof navigator !== "undefined") {
        var langs = navigator.languages || (navigator.language ? [navigator.language] : []);
        for (var i = 0; i < langs.length; i++) {
          var n = normalizeLang(langs[i]);
          if (n !== FALLBACK || String(langs[i]).toLowerCase().indexOf("en") === 0) { return n; }
        }
      }
    } catch (e) { /* no navigator, fall back to English */ }
    return FALLBACK;
  }

  function storedLanguage() {
    try {
      if (typeof localStorage !== "undefined") {
        var saved = localStorage.getItem("trueorigin_lang");
        if (saved && SUPPORTED[normalizeLang(saved)]) { return normalizeLang(saved); }
      }
    } catch (e) { /* storage blocked */ }
    return null;
  }

  function setDictionary(lang, dict) {
    var code = normalizeLang(lang);
    store[code] = dict || {};
    return code;
  }

  function getDictionary(lang) {
    return store[normalizeLang(lang)] || null;
  }

  function hasTranslation(key, lang) {
    var dict = getDictionary(lang);
    return !!(dict && typeof dict[key] === "string" && dict[key].trim() !== "");
  }

  /* Translate a key. Requested language first, English second,
     the key itself last, so a missing translation never shows a
     blank and never blocks the page. */
  function t(key, lang) {
    var code = normalizeLang(lang || currentLanguage);
    if (hasTranslation(key, code)) { return store[code][key]; }
    if (code !== FALLBACK && hasTranslation(key, FALLBACK)) { return store[FALLBACK][key]; }
    return key;
  }

  function missingKeys(lang) {
    var code = normalizeLang(lang);
    var dict = store[code] || {};
    var missing = [];
    for (var i = 0; i < REQUIRED_KEYS.length; i++) {
      var k = REQUIRED_KEYS[i];
      if (typeof dict[k] !== "string" || dict[k].trim() === "") { missing.push(k); }
    }
    return missing;
  }

  function getDirection(lang) {
    var entry = SUPPORTED[normalizeLang(lang)];
    return entry ? entry.dir : "ltr";
  }

  function setLanguage(lang) {
    var code = normalizeLang(lang);
    if (!SUPPORTED[code]) { code = FALLBACK; }
    currentLanguage = code;
    try {
      if (typeof localStorage !== "undefined") { localStorage.setItem("trueorigin_lang", code); }
    } catch (e) { /* storage blocked, language still applies for this visit */ }
    try {
      if (typeof document !== "undefined") {
        document.documentElement.lang = code;
        document.documentElement.dir = getDirection(code);
      }
    } catch (e) { /* no document */ }
    return currentLanguage;
  }

  function getLanguage() { return currentLanguage; }

  function getFetch() {
    if (typeof fetch === "function") { return fetch; }
    return null;
  }

  /* Load one language file in the browser. A failed fetch is not
     fatal: the language stays English until its file loads. */
  async function loadLanguage(lang, fetchImpl) {
    var code = normalizeLang(lang);
    if (store[code]) { return store[code]; }
    var doFetch = fetchImpl || getFetch();
    if (!doFetch) { return null; }
    try {
      var res = await doFetch(basePath + code + ".json");
      if (!res.ok) { return null; }
      var dict = await res.json();
      store[code] = dict || {};
      return store[code];
    } catch (e) { return null; }
  }

  /* Apply the current language to a page. Elements marked
     data-i18n="key" get their text, data-i18n-placeholder="key"
     gets its placeholder. Unknown keys are left alone. */
  function applyToDocument(doc) {
    var d = doc || (typeof document !== "undefined" ? document : null);
    if (!d) { return 0; }
    var count = 0;
    var els = d.querySelectorAll ? d.querySelectorAll("[data-i18n]") : [];
    for (var i = 0; i < els.length; i++) {
      var key = els[i].getAttribute("data-i18n");
      if (!key) { continue; }
      var value = t(key);
      if (value !== key) { els[i].textContent = value; count += 1; }
    }
    var holders = d.querySelectorAll ? d.querySelectorAll("[data-i18n-placeholder]") : [];
    for (var j = 0; j < holders.length; j++) {
      var pkey = holders[j].getAttribute("data-i18n-placeholder");
      if (!pkey) { continue; }
      var pvalue = t(pkey);
      if (pvalue !== pkey) { holders[j].setAttribute("placeholder", pvalue); count += 1; }
    }
    return count;
  }

  /* Fill a <select> with the supported languages, in their own
     native names, and select the current one. */
  function buildLanguageOptions(selectEl) {
    if (!selectEl) { return; }
    selectEl.innerHTML = "";
    var codes = Object.keys(SUPPORTED);
    for (var i = 0; i < codes.length; i++) {
      var code = codes[i];
      var opt = typeof document !== "undefined" ? document.createElement("option") : null;
      if (!opt) { continue; }
      opt.value = code;
      opt.textContent = SUPPORTED[code].native;
      if (code === currentLanguage) { opt.selected = true; }
      selectEl.appendChild(opt);
    }
  }

  /* Page start: stored choice first, browser language second,
     English last. Loads the language file, then applies it. */
  async function initPageLanguage(selectEl) {
    var chosen = storedLanguage() || detectLanguage();
    currentLanguage = normalizeLang(chosen);
    await loadLanguage(FALLBACK);
    if (currentLanguage !== FALLBACK) { await loadLanguage(currentLanguage); }
    setLanguage(currentLanguage);
    if (selectEl) { buildLanguageOptions(selectEl); }
    applyToDocument();
    return currentLanguage;
  }

  var api = {
    supported: SUPPORTED,
    requiredKeys: REQUIRED_KEYS,
    fallback: FALLBACK,
    normalizeLang: normalizeLang,
    isSupported: isSupported,
    detectLanguage: detectLanguage,
    storedLanguage: storedLanguage,
    setDictionary: setDictionary,
    getDictionary: getDictionary,
    hasTranslation: hasTranslation,
    t: t,
    missingKeys: missingKeys,
    getDirection: getDirection,
    setLanguage: setLanguage,
    getLanguage: getLanguage,
    loadLanguage: loadLanguage,
    applyToDocument: applyToDocument,
    buildLanguageOptions: buildLanguageOptions,
    initPageLanguage: initPageLanguage,
    setBasePath: function (p) { basePath = String(p || "i18n/"); },
    getBasePath: function () { return basePath; }
  };

  if (typeof module !== "undefined" && module.exports) { module.exports = api; }
  global.TrueOriginI18n = api;
})(typeof window !== "undefined" ? window : globalThis);
