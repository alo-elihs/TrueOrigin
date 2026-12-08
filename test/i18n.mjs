// TrueOrigin v0.8 translation tests. No network, no wallet, no gas.
// Run: node --test test/i18n.mjs
// Checks every language file has every required verdict key, that
// missing keys fall back to English, that unknown languages fall
// back to English, that browser language tags normalise, that
// Arabic is right to left, and that the verdict translation in
// verify.js uses the language files when they are loaded.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { runInThisContext } from "node:vm";
import { ethers } from "ethers";

globalThis.ethers = ethers;
globalThis.localStorage = {
  _store: {},
  getItem(k) { return this._store[k] ?? null; },
  setItem(k, v) { this._store[k] = String(v); },
  removeItem(k) { delete this._store[k]; },
};

for (const file of ["core/identity.js", "core/ledger.js", "core/i18n.js", "verify.js"]) {
  runInThisContext(readFileSync(new URL("../" + file, import.meta.url), "utf8"), {
    filename: file,
  });
}

const I18n = globalThis.TrueOriginI18n;
const Verify = globalThis.TrueOriginVerify;
const I18N_DIR = new URL("../i18n/", import.meta.url);

const LANGUAGES = ["en", "fr", "es", "ar", "pt", "zh", "hi", "ru", "de", "sw"];
const SEVEN_WORDS = {
  colorGreen: true, colorAmber: true, colorRed: true,
  authenticFirstUse: true, expired: true, notRegistered: true,
  unverifiedProducer: true,
};

test("every language file exists and is valid JSON", () => {
  const files = readdirSync(I18N_DIR).filter((f) => f.endsWith(".json")).sort();
  assert.deepEqual(files, LANGUAGES.map((l) => l + ".json").sort());
  for (const lang of LANGUAGES) {
    const dict = JSON.parse(readFileSync(new URL("../i18n/" + lang + ".json", import.meta.url), "utf8"));
    assert.equal(typeof dict, "object");
  }
});

test("every language file has every required key, non empty", () => {
  assert.equal(I18n.requiredKeys.length, 54);
  for (const lang of LANGUAGES) {
    const dict = JSON.parse(readFileSync(new URL("../i18n/" + lang + ".json", import.meta.url), "utf8"));
    I18n.setDictionary(lang, dict);
    assert.deepEqual(I18n.missingKeys(lang), [], lang + " is missing keys");
  }
});

test("the seven required verdict words are translated, not English, in every language but English", () => {
  for (const lang of LANGUAGES) {
    if (lang === "en") { continue; }
    const dict = JSON.parse(readFileSync(new URL("../i18n/" + lang + ".json", import.meta.url), "utf8"));
    I18n.setDictionary(lang, dict);
    for (const key of Object.keys(SEVEN_WORDS)) {
      assert.notEqual(I18n.t(key, lang), I18n.t(key, "en"), lang + " key " + key + " is still English");
      assert.notEqual(I18n.t(key, lang), key, lang + " key " + key + " is untranslated");
    }
  }
});

test("missing keys fall back to English, never to a blank", () => {
  I18n.setDictionary("fr", { expired: "Expiré" });
  assert.equal(I18n.t("expired", "fr"), "Expiré");
  assert.equal(I18n.t("notRegistered", "fr"), "Not registered on TrueOrigin");
  assert.equal(I18n.t("noSuchKey", "fr"), "noSuchKey");
  assert.deepEqual(I18n.missingKeys("fr").slice(0, 3), ["colorGreen", "colorAmber", "colorRed"]);
});

test("unknown languages and tags fall back to English", () => {
  assert.equal(I18n.normalizeLang("xx"), "en");
  assert.equal(I18n.normalizeLang(""), "en");
  assert.equal(I18n.t("expired", "xx"), "Expired");
  assert.equal(I18n.t("expired", "klingon"), "Expired");
});

test("browser language tags normalise to the supported codes", () => {
  assert.equal(I18n.normalizeLang("fr-FR"), "fr");
  assert.equal(I18n.normalizeLang("fr_FR"), "fr");
  assert.equal(I18n.normalizeLang("pt-BR"), "pt");
  assert.equal(I18n.normalizeLang("es-MX"), "es");
  assert.equal(I18n.normalizeLang("zh-Hans-CN"), "zh");
  assert.equal(I18n.normalizeLang("zh-TW"), "zh");
  assert.equal(I18n.normalizeLang("ar-EG"), "ar");
  assert.equal(I18n.normalizeLang("de-DE"), "de");
  assert.equal(I18n.normalizeLang("sw-KE"), "sw");
  assert.equal(I18n.normalizeLang("en-US"), "en");
});

test("Arabic is right to left, the rest are left to right", () => {
  assert.equal(I18n.getDirection("ar"), "rtl");
  for (const lang of ["en", "fr", "es", "pt", "zh", "hi", "ru", "de", "sw"]) {
    assert.equal(I18n.getDirection(lang), "ltr");
  }
  I18n.setLanguage("ar");
  assert.equal(I18n.getLanguage(), "ar");
  assert.equal(globalThis.localStorage.getItem("trueorigin_lang"), "ar");
  I18n.setLanguage("en");
});

test("detectLanguage reads the browser language, never an IP address", () => {
  Object.defineProperty(globalThis, "navigator", { value: { language: "es-ES", languages: ["es-ES", "es", "en"] }, configurable: true });
  try {
    assert.equal(I18n.detectLanguage(), "es");
  } finally {
    delete globalThis.navigator;
  }
  Object.defineProperty(globalThis, "navigator", { value: { language: "xx-YY", languages: ["xx-YY"] }, configurable: true });
  try {
    assert.equal(I18n.detectLanguage(), "en");
  } finally {
    delete globalThis.navigator;
  }
});

test("verdict translation uses the language files when loaded", () => {
  for (const lang of LANGUAGES) {
    const dict = JSON.parse(readFileSync(new URL("../i18n/" + lang + ".json", import.meta.url), "utf8"));
    I18n.setDictionary(lang, dict);
  }
  I18n.setDictionary("en", JSON.parse(readFileSync(new URL("../i18n/en.json", import.meta.url), "utf8")));
  assert.equal(Verify.translateTitle("Expired", "es"), "Caducado");
  assert.equal(Verify.translateTitle("Expired", "ar"), "منتهي الصلاحية");
  assert.equal(Verify.translateTitle("Expired", "zh"), "已过期");
  assert.equal(Verify.translateTitle("Expired", "sw"), "Imekwisha muda wake");
  assert.equal(Verify.translateTitle("Authentic, first use", "de"), "Echt, erste Verwendung");
  assert.equal(Verify.translateTitle("Unverified producer", "ru"), "Непроверенный производитель");
  assert.equal(Verify.translateTitle("Not registered on TrueOrigin", "hi"), "TrueOrigin पर पंजीकृत नहीं");
  const v = Verify.localizeVerdict({ title: "Expired", detail: "English detail.", level: "red" }, "pt");
  assert.equal(v.title, "Expirado");
  assert.match(v.detail, /expirou/);
  assert.equal(v.language, "pt");
});

test("verdict translation still works in French when a dictionary is empty", () => {
  // Empty the French dictionary: the built in tables in verify.js
  // are the fallback, so French still translates.
  const full = JSON.parse(readFileSync(new URL("../i18n/fr.json", import.meta.url), "utf8"));
  I18n.setDictionary("fr", {});
  try {
    assert.equal(Verify.translateTitle("Expired", "fr"), "Expiré");
    assert.equal(Verify.translateTitle("Authentic, first use", "fr"), "Authentique, première utilisation");
  } finally {
    I18n.setDictionary("fr", full);
  }
});
