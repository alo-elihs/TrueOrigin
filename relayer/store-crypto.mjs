// TrueOrigin relayer store encryption, v0.8.
//
// The custodial store holds producer private keys and concealed
// code hashes. In v0.6 it was written to disk and to Workers KV
// as plaintext. In v0.8 it is encrypted at rest with AES-256-GCM
// whenever a store key is configured, and the same encrypted
// blob is the offline backup format.
//
// Key: RELAYER_STORE_KEY, 64 hex characters, 32 bytes, from the
// environment only. Never commit a real key, never log one, never
// return one in an API response. Generate one with:
//   node relayer/backup.mjs keygen
// The key itself is never stored in the repo. Without the key the
// store cannot be decrypted, so keep the key and a backup blob in
// a safe place outside the repo, for example a password manager.
// Losing the key loses the producer wallets, exactly like losing
// the plaintext file did in v0.6, only now a stolen file is
// useless without the key.
//
// This module uses WebCrypto only, so the same code runs in Node
// and in Cloudflare Workers. No Node only import lives here.
const subtle = globalThis.crypto?.subtle;
const getRandomValues = (bytes) => globalThis.crypto.getRandomValues(bytes);

function keyBytes(keyHex) {
  if (typeof keyHex !== "string" || !/^[0-9a-fA-F]{64}$/.test(keyHex.trim())) {
    throw new Error(
      "RELAYER_STORE_KEY must be 64 hex characters, 32 bytes. Generate one with: node relayer/backup.mjs keygen"
    );
  }
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = parseInt(keyHex.trim().slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function toBase64(bytes) {
  let binary = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function generateStoreKeyHex() {
  const bytes = getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function isEncryptedStoreText(text) {
  if (typeof text !== "string" || !text.trim()) return false;
  try {
    const parsed = JSON.parse(text);
    return parsed && parsed.v === 1 && parsed.alg === "AES-256-GCM" && typeof parsed.iv === "string" && typeof parsed.data === "string";
  } catch {
    return false;
  }
}

async function importKey(keyHex) {
  if (!subtle) throw new Error("WebCrypto is not available in this runtime, so the store cannot be encrypted.");
  return subtle.importKey("raw", keyBytes(keyHex), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function encryptStoreText(plaintext, keyHex) {
  const key = await importKey(keyHex);
  const iv = getRandomValues(new Uint8Array(12));
  const sealed = await subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plaintext)
  );
  return JSON.stringify({
    v: 1,
    alg: "AES-256-GCM",
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(sealed)),
  });
}

export async function decryptStoreText(blob, keyHex) {
  if (!isEncryptedStoreText(blob)) {
    throw new Error("Store blob is not an encrypted v0.8 store. It may be a v0.6 plaintext store, load it as plaintext instead.");
  }
  const parsed = JSON.parse(blob);
  const key = await importKey(keyHex);
  let plain;
  try {
    plain = await subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(parsed.iv) },
      key,
      fromBase64(parsed.data)
    );
  } catch {
    throw new Error("Store decryption failed. The key is wrong, or the backup was tampered with. Check RELAYER_STORE_KEY and try the backup again.");
  }
  return new TextDecoder().decode(plain);
}

// Offline backup format. The ciphertext is the encrypted store
// itself, so a backup file is useless without the store key, and
// safe to keep in any safe place outside the repo. The manifest
// carries no keys and no producer secrets, only counts.
export async function exportBackup(plaintext, keyHex) {
  const ciphertext = await encryptStoreText(plaintext, keyHex);
  let producerCount = 0;
  let concealedCount = 0;
  try {
    const data = JSON.parse(plaintext);
    producerCount = Array.isArray(data.producers) ? data.producers.length : 0;
    concealedCount = Array.isArray(data.concealedHashes) ? data.concealedHashes.length : 0;
  } catch {
    // Counts are informational only, a backup of an unreadable
    // store still exports, and the error surfaces on import.
  }
  return {
    format: "trueorigin-relayer-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    producerCount,
    concealedCount,
    ciphertext,
  };
}

export async function importBackup(backup, keyHex) {
  const parsed = typeof backup === "string" ? JSON.parse(backup) : backup;
  if (!parsed || parsed.format !== "trueorigin-relayer-backup" || parsed.version !== 1 || typeof parsed.ciphertext !== "string") {
    throw new Error("Not a trueorigin-relayer-backup v1 file. Check the backup file and try again.");
  }
  return decryptStoreText(parsed.ciphertext, keyHex);
}
