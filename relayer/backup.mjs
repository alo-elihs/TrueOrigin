// TrueOrigin relayer backup CLI, v0.8. Node only, no network,
// no deploy, no spend. It never prints a key, a private key, or
// a concealed code.
//
//   node relayer/backup.mjs keygen
//     Prints a fresh RELAYER_STORE_KEY. Put it in relayer/.env
//     or a Wrangler secret, never in GitHub, never in a chat.
//
//   node relayer/backup.mjs export [out-file]
//     Reads the store file, decrypts it when it is encrypted,
//     and writes an encrypted backup blob. Default out file is
//     relayer/backup-YYYY-MM-DD.json. Keep backups outside the
//     repo or in a safe place, never commit one.
//
//   node relayer/backup.mjs verify <backup-file>
//     Decrypts a backup with RELAYER_STORE_KEY and prints only
//     counts: producers, concealed hashes, and spend today.
//     It never prints keys or codes.
//
//   node relayer/backup.mjs restore <backup-file>
//     Writes the decrypted store back to the store file,
//     re-encrypted with the current RELAYER_STORE_KEY when one
//     is set. Refuses to overwrite a store file that already
//     holds producers unless --force is passed.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  generateStoreKeyHex,
  encryptStoreText,
  decryptStoreText,
  isEncryptedStoreText,
  exportBackup,
  importBackup,
} from "./store-crypto.mjs";
import { deserializeStore } from "./handler.mjs";

const root = dirname(fileURLToPath(import.meta.url));

function loadEnvFile(path) {
  const env = {};
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return env;
  }
  for (const line of text.split("\n")) {
    const clean = line.trim();
    if (!clean || clean.startsWith("#")) continue;
    const eq = clean.indexOf("=");
    if (eq > 0) env[clean.slice(0, eq).trim()] = clean.slice(eq + 1).trim();
  }
  return env;
}

function loadEnv() {
  return { ...loadEnvFile(resolve(root, ".env")), ...process.env };
}

function storeKey(env) {
  return (env.RELAYER_STORE_KEY || "").trim() || null;
}

function dataFile(env) {
  return resolve(root, env.RELAYER_DATA_FILE || "data.json");
}

async function readStorePlaintext(env) {
  const file = dataFile(env);
  if (!existsSync(file)) throw new Error(`Store file not found: ${file}. The relayer has not created a store yet.`);
  const text = readFileSync(file, "utf8");
  if (isEncryptedStoreText(text)) {
    const key = storeKey(env);
    if (!key) throw new Error("Store is encrypted but RELAYER_STORE_KEY is not set. Set it in relayer/.env and try again.");
    return decryptStoreText(text, key);
  }
  return text;
}

function storeCounts(plaintext) {
  const store = deserializeStore(plaintext);
  return {
    producers: store.producers.size,
    concealedHashes: store.concealedHashes.size,
    usedConcealed: store.usedConcealed.size,
    spendDay: store.spend?.day || null,
    spendWei: store.spend?.wei || "0",
  };
}

async function main() {
  const [command, arg, flag] = process.argv.slice(2);
  const env = loadEnv();
  if (command === "keygen") {
    console.log("Put this in relayer/.env as RELAYER_STORE_KEY, or set it with:");
    console.log("  npx wrangler secret put RELAYER_STORE_KEY");
    console.log("Never commit it, never paste it in a chat.");
    console.log(generateStoreKeyHex());
    return;
  }
  if (command === "export") {
    const plaintext = await readStorePlaintext(env);
    const key = storeKey(env);
    if (!key) {
      throw new Error("RELAYER_STORE_KEY is not set. A backup without encryption is just a copy of the plaintext store, so export refuses. Set the key first, then export again.");
    }
    const backup = await exportBackup(plaintext, key);
    const out = resolve(
      process.cwd(),
      arg || `relayer/backup-${new Date().toISOString().slice(0, 10)}.json`
    );
    writeFileSync(out, JSON.stringify(backup, null, 2) + "\n");
    console.log(`Backup written to ${out}`);
    console.log(`Producers: ${backup.producerCount}, concealed hashes: ${backup.concealedCount}.`);
    console.log("Keep this file in a safe place outside the repo. It is encrypted, but it is useless without RELAYER_STORE_KEY, and the key is not in this file.");
    return;
  }
  if (command === "verify") {
    if (!arg) throw new Error("Usage: node relayer/backup.mjs verify <backup-file>");
    const key = storeKey(env);
    if (!key) throw new Error("RELAYER_STORE_KEY is not set. Set it in relayer/.env and try again.");
    const plaintext = await importBackup(readFileSync(resolve(process.cwd(), arg), "utf8"), key);
    const counts = storeCounts(plaintext);
    console.log("Backup decrypts cleanly.");
    console.log(`Producers: ${counts.producers}, concealed hashes: ${counts.concealedHashes}, used concealed: ${counts.usedConcealed}.`);
    console.log(`Spend day: ${counts.spendDay || "(none)"}.`);
    return;
  }
  if (command === "restore") {
    if (!arg) throw new Error("Usage: node relayer/backup.mjs restore <backup-file> [--force]");
    const key = storeKey(env);
    if (!key) throw new Error("RELAYER_STORE_KEY is not set. Set it in relayer/.env and try again.");
    const file = dataFile(env);
    if (existsSync(file) && flag !== "--force") {
      const current = await readStorePlaintext(env).catch(() => "");
      const counts = current ? storeCounts(current) : { producers: 0 };
      if (counts.producers > 0) {
        throw new Error(`Store file ${file} already holds ${counts.producers} producers. Restore refuses to overwrite it. Pass --force to overwrite it, after taking a backup of the current store.`);
      }
    }
    const plaintext = await importBackup(readFileSync(resolve(process.cwd(), arg), "utf8"), key);
    // Validate it parses as a store before writing anything.
    deserializeStore(plaintext);
    writeFileSync(file, await encryptStoreText(plaintext, key));
    console.log(`Store restored to ${file}, encrypted with the current RELAYER_STORE_KEY.`);
    return;
  }
  throw new Error("Usage: node relayer/backup.mjs <keygen|export [out-file]|verify <backup-file>|restore <backup-file> [--force]>");
}

main().catch((e) => {
  console.error("Backup failed:", e?.message || e);
  process.exit(1);
});
