// TrueOrigin relayer, v0.8. Free tier gas payer for producers and shoppers.
//
// The limit v0.6 fixes: producer registration needed MetaMask and
// test POL, and a concealed code use was recorded on the shopper
// device only, not on chain, so another shopper elsewhere could
// not see that use. The relayer fixes both, with no paid service
// and no mainnet: it pays Amoy test gas from its own test wallet,
// funded free from the Polygon faucet.
//
// VERIFICATION IS NOT LOWERED. This is the rule the relayer
// enforces, and the wallet free path is convenience only:
// - The v0.4 verified maker system is unchanged. Company prefix
//   is tied to a GS1 company prefix, a company domain, and a
//   business registration, checked by a human reviewer. Levels
//   stay Unverified, Pending, Verified, Certified.
// - The relayer checks makerVerificationLevel before it
//   registers a batch. A Live batch needs a Verified or
//   Certified maker, level 2 or 3. A batch from an Unverified
//   or Pending maker is rejected for Live use, with a clear
//   error telling the producer to submit verification evidence
//   and wait for human review. Test mode exists so a producer
//   can try the flow, but a test batch is marked test only and
//   its products show Amber, never Green, exactly as v0.4 says.
// - A Live batch also needs the company prefix to be owned by
//   that maker on chain, checked with getPrefixOwner. A prefix
//   owned by another maker is rejected. A prefix never claimed
//   is rejected for Live use: claim it first with
//   /claim-prefix, with domain and GS1 proof hashes. A second
//   claim for the same prefix is rejected by the contract and
//   by the relayer, and the real company files a dispute with
//   /dispute-prefix. Resolving a dispute is owner only, and an
//   upheld dispute deactivates the squatter maker and every
//   product they registered, so their scans show Red.
// - A scammer who registers first with a real company name
//   gets an Unverified maker account and nothing more. No
//   Live batch, no Green, no prefix, until a human reviewer
//   checks business registration, GS1 certificate, and domain.
//   The relayer never verifies a maker itself. Only the owner
//   calls verifyMaker or certifyMaker, after human review.
//
// How it works, and why it is built this way:
// - The contract requires the signer to equal the maker
//   (registerBatch checks signature recovers to msg.sender, and
//   onlyMaker requires msg.sender to be a maker). A relayer
//   cannot sign as a producer with the relayer wallet, because
//   then the relayer would be the on chain maker, and its
//   Verified status would be laundered onto every producer that
//   used it. That would break the v0.4 trust model.
// - So the relayer creates one custodial test wallet per
//   producer, held server side only, never in the browser and
//   never in GitHub. That wallet registers as the maker on
//   chain, signs its own birth records, and sends its own batch
//   transactions. The relayer funds it with test POL from the
//   relayer wallet before each step. Gas is still paid from the
//   relayer test wallet, just through the producer wallet.
// - A relayed producer starts Unverified, level 0, exactly like
//   a wallet producer, so relayed products show Amber, never
//   Green, until a human verifies that producer and the owner
//   calls verifyMaker on the producer wallet address.
// - recordScan is permissionless, so the relayer wallet itself
//   sends scan and concealed use transactions. A concealed use
//   is checked against the stored code hash first, then proved
//   on chain with recordScanWithConcealed, so a second use is
//   rejected before any gas is spent, and a unit with no stored
//   hash cannot be checked at all.
//
// Security limits, read docs/RELAYER.md before deploying:
// - AUTH, v0.8. An email address alone proves nothing. Every
//   write after maker creation needs a signed challenge from
//   the producer wallet bound to that email: the producer calls
//   POST /auth-challenge, signs the returned message with their
//   own wallet, and sends the signature with the write. The
//   relayer verifies the signature recovers to the bound
//   address, checks the nonce is fresh and single use, then
//   allows /register-batch, /submit-verification, /claim-prefix,
//   and /dispute-prefix. Anyone who only knows a producer email
//   cannot register batches as that producer. Binding happens
//   at /register-maker, or later with /bind-auth, by signing a
//   bind message with the wallet being bound. The custodial
//   producer wallet itself is never handed out and never signs
//   challenges: the producer signs with their own wallet, which
//   costs no gas. A one time email code is the documented
//   alternative for a producer with no wallet, but it is not
//   implemented in v0.8: it proves inbox control, the signed
//   challenge proves wallet control, and neither on its own
//   proves the other, so a first registration is still
//   first come and the automatic domain check plus human review
//   are the gates before any Live batch. There is no manual
//   domain allowlist any more: a domain is approved automatically
//   when its maker is Verified or Certified on chain, the domain
//   matches the maker profile domain on chain, and the automatic
//   checks in verification/checks.mjs do not fail.
// - CORS, v0.8. The relayer only answers browser requests from
//   the TrueOrigin site origin, https://alo-elihs.github.io,
//   and http://localhost:8787 for local testing, configurable
//   with RELAYER_ALLOWED_ORIGINS. Any other Origin gets 403
//   origin-not-allowed and no CORS headers. Requests with no
//   Origin header, curl and server to server calls, are not
//   browser requests and are answered without CORS headers.
// - The relayer is custodial. It holds producer test wallet
//   keys and its own key server side. Anyone who gets those
//   keys can spend the relayer test POL. Never log a key, never
//   put one in GitHub, never return one in an API response.
// - STORE, v0.8. The store is encrypted at rest with AES-256-GCM
//   when RELAYER_STORE_KEY is set, see relayer/store-crypto.mjs
//   and relayer/backup.mjs for the offline backup export. Without
//   the key the store is written as plaintext and the server
//   warns at startup, local testing only. Never commit a real
//   key or a backup file.
// - DOMAIN APPROVAL IS AUTOMATIC, v0.8.1. There is no manual
//   allowlist gate any more. RELAYER_APPROVED_DOMAINS is an
//   optional extra list, kept for a test domain or an explicit
//   note, and an empty list refuses nothing. A domain is
//   approved automatically when its maker is Verified or
//   Certified on chain, level 2 or 3, the domain matches the
//   maker profile domain on chain, and the automatic checks in
//   verification/checks.mjs do not fail for that maker. An
//   Unverified or Pending maker is still refused Live, a failed
//   automatic check still refuses Live, and a domain that does
//   not match the maker profile is still refused. The relayer
//   never verifies a maker itself: only the owner calls
//   verifyMaker or certifyMaker, after human review.
// - Rate limits live in the store, not in memory, so they
//   survive a restart and a Worker cold start: per IP, per
//   email, per serial. A daily POL spend cap, default 1.0 POL
//   testnet, rejects new batches when it is hit, and the health
//   endpoint reports spend today. The cap counts producer
//   funding top ups, at the full funded amount, which is a
//   conservative over count when a wallet only needed a top up.
//   Scan gas paid directly by the relayer wallet is not counted
//   in v0.8, so the operator still watches the wallet balance.
// - Amoy testnet only. The chain adapter refuses any chain id
//   other than 80002. Not audited, do not use on mainnet.
//
// This file has no network server in it. It exports createRelayer,
// used by relayer/server.mjs (Node, plain http, no framework) and
// by relayer/worker.mjs (Cloudflare Workers, fetch handler), and
// by test/relayer.mjs with a mock chain that spends no gas.
import { ethers } from "ethers";
import "../core/identity.js";
import { canonicalBirthJson } from "../scripts/canonical.mjs";
import { runAllChecks, runFallbackChecks, generateFallbackGtin } from "../verification/checks.mjs";
import { verifyLabAttestation, registerLab, getLab, listLabs, LAB_REGISTRY } from "../verification/labs.mjs";

// keccak256 over standard ABI encoding (Solidity abi.encode), not the
// packed encoding. Same helper as scripts/merkle-batch.mjs, kept local
// so this file stays independent and worker-safe: it must not import
// scripts/merkle-batch.mjs, which reads node:fs. See the note there.
function keccakAbi(types, values) {
  return ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(types, values));
}

const Identity = globalThis.TrueOriginIdentity;

export const CHAIN_ID = 80002;
export const CONTRACT_ADDRESS_DEFAULT =
  "0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7";
export const VIEWS_ADDRESS_DEFAULT =
  "0x18e018F13884f6eaaE01ac2b44ac3e2affffEfF1";
export const EXPLORER = "https://amoy.polygonscan.com";
export const RELAYER_VERSION = "0.9.3";

// CORS allowlist. The TrueOrigin site origin, plus localhost
// for local testing. Configurable with RELAYER_ALLOWED_ORIGINS,
// comma separated. Anything else is denied.
export const DEFAULT_ALLOWED_ORIGINS = [
  "https://alo-elihs.github.io",
  "http://localhost:8787",
];

// Daily POL spend cap, testnet. Counts producer funding top ups.
// Configurable with RELAYER_DAILY_SPEND_CAP_POL.
export const DEFAULT_DAILY_SPEND_CAP_POL = "1.0";
export const SPEND_ALERT_PERCENT = 80;

// A challenge nonce lives 10 minutes and is single use.
export const CHALLENGE_TTL_MS = 10 * 60 * 1000;

export function parseAllowedOrigins(value) {
  const list = String(value || "")
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean);
  return list.length ? list : [...DEFAULT_ALLOWED_ORIGINS];
}

export function isOriginAllowed(origin, allowedOrigins) {
  // No Origin header means not a browser request, so CORS does
  // not apply. A present Origin must be on the allowlist.
  if (!origin) return true;
  const allowed = allowedOrigins || DEFAULT_ALLOWED_ORIGINS;
  return allowed.includes(String(origin).trim());
}

export function corsHeadersFor(origin, allowedOrigins) {
  if (!origin || !isOriginAllowed(origin, allowedOrigins)) return null;
  return {
    "Access-Control-Allow-Origin": String(origin).trim(),
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

// Signed challenge auth, v0.8. The producer signs these exact
// messages with their own wallet, never with the custodial
// producer wallet, which they never hold. Signing costs no gas.
export function authBindMessage(email, address) {
  return (
    "TrueOrigin relayer: bind producer wallet\n" +
    `email: ${String(email).trim().toLowerCase()}\n` +
    `address: ${String(address).trim().toLowerCase()}`
  );
}

export function authChallengeMessage(email, nonce, expiresAtIso) {
  return (
    "TrueOrigin relayer auth\n" +
    `email: ${String(email).trim().toLowerCase()}\n` +
    `nonce: ${nonce}\n` +
    `expires: ${expiresAtIso}`
  );
}

// The verdict rule, as a single pure function, so it can be
// tested on its own. Green needs all three: a Verified or
// Certified maker, Live mode, and the company prefix owned by
// that maker. Anything else is Amber, and a deactivated maker
// is Red. No relayer bug can turn an Unverified product Green,
// because this function never returns Green for level 0 or 1,
// and the scan page applies the same rule from the on chain
// level, not from anything the relayer claims.
export function productVerdict({ level, mode, prefixOwned, deactivated }) {
  if (deactivated) return "Red";
  if (mode === "live" && (level === 2 || level === 3) && prefixOwned) return "Green";
  return "Amber";
}

// Automatic domain approval, v0.8.1, as a single pure function
// so it can be tested on its own. A domain is approved when
// all three hold: the maker is Verified or Certified, level 2
// or 3, on chain; the domain matches the maker profile domain
// on chain; and the automatic checks did not fail. A missing
// on chain profile domain means the maker never submitted
// verification evidence through the relayer, so the relayer
// store domain is used as the profile domain instead, and the
// level gate still applies. A failed automatic check is passed
// in as checksFailed true, and it always refuses, never passes.
export function isDomainAutoApproved({ level, profileDomain, emailDomain, checksFailed }) {
  if (checksFailed) return false;
  if (level !== 2 && level !== 3) return false;
  const profile = String(profileDomain || "").trim().toLowerCase();
  const email = String(emailDomain || "").trim().toLowerCase();
  if (!email) return false;
  if (profile && profile !== email) return false;
  return true;
}

// Test POL the relayer sends to a producer wallet. A maker
// registration is a small transaction, a batch of up to 20 units
// cost about 0.11 POL for 3 units in the v0.3 live test, so a
// batch is funded with 0.2 POL when the producer wallet is low.
export const MAKER_FUND_POL = "0.05";
export const BATCH_FUND_POL = "0.2";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PREFIX_RE = /^[A-Z]{4}$/;
const SERIAL_RE = /^[A-Z0-9]{6,32}$/;
const CONCEALED_RE = /^[A-Z0-9]{8}$/;
const BYTES32_RE = /^0x[0-9a-fA-F]{64}$/;

export function createStore() {
  return {
    // email (lowercase) -> { name, email, domain, companyPrefix,
    //   gs1Prefix, businessReg, address, privateKey, authAddress,
    //   createdAt, makerTxHash }
    // authAddress is the producer controlled wallet bound to
    // this email, lowercase. Writes need a signature from it.
    producers: new Map(),
    // serial -> SHA 256 hex of serial + "|" + concealed code
    concealedHashes: new Map(),
    // serial -> GTIN it was registered under. A bare serial
    // carries no GTIN, and the contract is keyed by GTIN plus
    // serial, so the scan page asks the relayer first, with
    // POST /resolve-serial, before it tries a chain lookup.
    serialGtins: new Map(),
    // serials whose concealed code the relayer already used on chain
    usedConcealed: new Set(),
    // Persistent rate limits, v0.8: key -> [unix ms hits].
    // Keys are prefixed, "ip:…", "batch:…", "concealed:…", so
    // the three limiters share one map and survive a restart
    // or a Worker cold start through the serialized store.
    rateLimits: new Map(),
    // Daily spend, v0.8: { day: "YYYY-MM-DD" UTC, wei: "0" }.
    // Counts producer funding top ups, reset when the day rolls.
    spend: { day: "", wei: "0" },
    // Active auth challenges, v0.8: email -> { nonce, message,
    //   expiresAt (unix ms), authAddress }. Single use, 10 min.
    authNonces: new Map(),
    // Review queue, v0.8-verify: plain objects, newest last.
    // { id, type, makerAddress, email, evidenceHash, checks,
    //   recommendation, status, note, createdAt, decidedAt }.
    // Types: verification-manual, verification-failed,
    // maker-deactivated. Status: open, approved, rejected,
    // reinstated. Decisions are recorded here; the on chain
    // verify, unverify, deactivate, and reactivate calls are
    // owner actions, see docs/REVIEW.md.
    reviewQueue: [],
    // Lab registry entries, v0.8-verify: lab id -> lab record,
    // synced into verification/labs.mjs on startup, so the
    // registry survives a restart. Labs are added only by the
    // operator with /register-lab, after checking accreditation.
    labs: new Map(),
    // Birth records published free through the relayer, v0.9:
    // product hash (keccak256 of the canonical birth record JSON)
    // -> public birth record JSON, no concealed codes. This is
    // the no key path: a producer with no IPFS key still gets a
    // public record shoppers can fetch, hosted free on the
    // Cloudflare Workers KV free tier. It is NOT IPFS, and the
    // response says so plainly. Records are capped at 100 KB
    // each and 1,000 records in the store, the free tier limit
    // in docs/IPFS.md, and old records are never deleted by the
    // relayer, the operator prunes them by hand if the cap is hit.
    records: new Map(),
    dirty: false,
  };
}

export function serializeStore(store) {
  // Prune rate limit hits older than the longest window, 1 hour,
  // so a reloaded store does not carry stale hits forever.
  const cutoff = Date.now() - 60 * 60 * 1000;
  const rateLimits = Array.from(store.rateLimits?.entries() || []).map(([key, hits]) => [
    key,
    (hits || []).filter((t) => t >= cutoff),
  ]).filter(([, hits]) => hits.length > 0);
  return JSON.stringify({
    producers: Array.from(store.producers.entries()),
    concealedHashes: Array.from(store.concealedHashes.entries()),
    serialGtins: Array.from(store.serialGtins?.entries() || []),
    usedConcealed: Array.from(store.usedConcealed),
    rateLimits,
    spend: store.spend || { day: "", wei: "0" },
    authNonces: Array.from(store.authNonces?.entries() || []),
    reviewQueue: store.reviewQueue || [],
    labs: Array.from(store.labs?.entries() || []),
    records: Array.from(store.records?.entries() || []),
  });
}

export function deserializeStore(text) {
  const store = createStore();
  if (!text) return store;
  const data = JSON.parse(text);
  store.producers = new Map(data.producers || []);
  store.concealedHashes = new Map(data.concealedHashes || []);
  store.serialGtins = new Map(data.serialGtins || []);
  store.usedConcealed = new Set(data.usedConcealed || []);
  // v0.6 stores have none of these fields, they default empty.
  store.rateLimits = new Map(data.rateLimits || []);
  store.spend = data.spend && typeof data.spend === "object"
    ? { day: data.spend.day || "", wei: String(data.spend.wei || "0") }
    : { day: "", wei: "0" };
  store.authNonces = new Map(data.authNonces || []);
  // v0.8-verify stores have none of these fields, they default empty.
  store.reviewQueue = Array.isArray(data.reviewQueue) ? data.reviewQueue : [];
  store.labs = new Map(data.labs || []);
  store.records = new Map(data.records || []);
  return store;
}

export class RateLimiter {
  constructor(max, windowMs, now, backing, onChange) {
    this.max = max;
    this.windowMs = windowMs;
    this.now = now || (() => Date.now());
    // backing is a shared Map when given, so hits persist in
    // the store across restarts. Without one it is in memory.
    this.hits = backing || new Map();
    this.onChange = onChange || null;
  }
  check(key) {
    const at = this.now();
    const list = (this.hits.get(key) || []).filter((t) => at - t < this.windowMs);
    if (list.length >= this.max) {
      const retryAfterSeconds = Math.ceil((list[0] + this.windowMs - at) / 1000);
      return { allowed: false, retryAfterSeconds: Math.max(retryAfterSeconds, 1) };
    }
    list.push(at);
    this.hits.set(key, list);
    if (this.onChange) this.onChange();
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

function fail(status, error, detail) {
  return { status, json: { ok: false, error, detail: detail || "" } };
}

function ok(json) {
  return { status: 200, json: { ok: true, ...json } };
}

function parseExpiry(value) {
  // Accept unix seconds as a number, or a date string like
  // "20 Nov 2028". Returns { unix, text } or null.
  if (typeof value === "number" && Number.isFinite(value)) {
    const unix = Math.floor(value);
    if (unix <= 0) return null;
    return { unix, text: new Date(unix * 1000).toISOString().slice(0, 10) };
  }
  if (typeof value === "string" && value.trim()) {
    const ms = Date.parse(value.trim());
    if (!Number.isFinite(ms)) return null;
    return { unix: Math.floor(ms / 1000), text: value.trim() };
  }
  return null;
}

function explorerTx(hash) {
  return `${EXPLORER}/tx/${hash}`;
}

function explorerAddress(address) {
  return `${EXPLORER}/address/${address}`;
}

export function createRelayer(config) {
  const chain = config.chain;
  const store = config.store || createStore();
  const now = config.now || (() => Date.now());
  const approvedDomains = (config.approvedDomains || []).map((d) =>
    String(d).trim().toLowerCase()
  );
  const contractAddress = chain.contractAddress || CONTRACT_ADDRESS_DEFAULT;
  const allowedOrigins = config.allowedOrigins || [...DEFAULT_ALLOWED_ORIGINS];
  const dailySpendCapPol = String(
    config.dailySpendCapPol || DEFAULT_DAILY_SPEND_CAP_POL
  );
  let dailySpendCapWei;
  try {
    dailySpendCapWei = ethers.parseEther(dailySpendCapPol);
  } catch {
    throw new Error(`dailySpendCapPol must be a POL amount like "1.0", got ${dailySpendCapPol}.`);
  }

  if (!store.serialGtins) store.serialGtins = new Map();
  if (!store.rateLimits) store.rateLimits = new Map();
  if (!store.authNonces) store.authNonces = new Map();
  if (!store.spend) store.spend = { day: "", wei: "0" };
  if (!Array.isArray(store.reviewQueue)) store.reviewQueue = [];
  if (!store.labs) store.labs = new Map();
  if (!store.records) store.records = new Map();
  // v0.8-verify automatic checks. The Companies House key is a
  // free API key, and it lives in the relayer server side secret
  // store only, never in the browser or in GitHub. Without it the
  // UK registry check is manual, never a pass. checksOverrides
  // is for tests only: injected lookup functions, so tests never
  // touch the network.
  const companiesHouseKey = (config.companiesHouseKey || "").trim() || null;
  // v0.9.1: OpenCorporates free token, server side secret only,
  // never in the browser or in GitHub. Without it the
  // OpenCorporates path is manual, never a pass. A free token
  // is at opencorporates.com/api_accounts/new, and setting it
  // needs the operator, it is not created by the relayer.
  const openCorporatesToken = (config.openCorporatesToken || "").trim() || null;
  const operatorKey = (config.operatorKey || "").trim() || null;
  const checksOverrides = config.checksOverrides || {};
  // Sync persisted labs into the lab registry, so a lab added
  // with /register-lab survives a restart.
  for (const entry of store.labs.values()) {
    if (!getLab(entry.id)) LAB_REGISTRY.push({ ...entry });
  }
  const markDirty = () => {
    store.dirty = true;
  };
  // Persistent rate limits, v0.8: all three limiters share the
  // store map, so hits survive a restart and a Worker cold start.
  const ipLimiter = new RateLimiter(60, 60 * 1000, now, store.rateLimits, markDirty);
  const emailBatchLimiter = new RateLimiter(3, 60 * 60 * 1000, now, store.rateLimits, markDirty);
  const serialConcealedLimiter = new RateLimiter(5, 10 * 60 * 1000, now, store.rateLimits, markDirty);

  // Daily spend cap, v0.8. Counts producer funding top ups, at
  // the full funded amount, which over counts when a wallet only
  // needed a top up. That fails safe: the cap trips early, never
  // late. Scan gas paid directly by the relayer wallet is not
  // counted here, see docs/RELAYER.md.
  function spendState() {
    const day = new Date(now()).toISOString().slice(0, 10);
    if (store.spend.day !== day) {
      store.spend = { day, wei: "0" };
      store.dirty = true;
    }
    return store.spend;
  }
  function spendStatus() {
    const state = spendState();
    const usedWei = BigInt(state.wei || "0");
    const remainingWei = dailySpendCapWei - usedWei;
    return {
      day: state.day,
      usedWei,
      usedPol: ethers.formatEther(usedWei),
      capPol: dailySpendCapPol,
      remainingPol: ethers.formatEther(remainingWei > 0n ? remainingWei : 0n),
      alert80: usedWei * 100n >= dailySpendCapWei * BigInt(SPEND_ALERT_PERCENT),
    };
  }
  function spendWarningJson() {
    const status = spendStatus();
    if (!status.alert80) return {};
    return {
      spendWarning: `Relayer spent ${status.usedPol} of its ${status.capPol} POL daily cap. Remaining ${status.remainingPol} POL for ${status.day}. Top up or wait for tomorrow when the cap resets at midnight UTC.`,
    };
  }
  function checkSpendCap(amountPol) {
    const amountWei = ethers.parseEther(String(amountPol));
    const status = spendStatus();
    if (status.usedWei + amountWei > dailySpendCapWei) {
      return {
        allowed: false,
        detail: `Daily spend cap hit: ${status.usedPol} of ${status.capPol} POL already spent today, and this step needs ${amountPol} POL more. No batch was registered and no gas was spent. The cap resets at midnight UTC, or the operator can raise RELAYER_DAILY_SPEND_CAP_POL.`,
        ...status,
      };
    }
    return { allowed: true, ...status };
  }
  async function fundWithCap(address, amountPol) {
    const check = checkSpendCap(amountPol);
    if (!check.allowed) {
      const error = new Error(check.detail);
      error.code = "daily-spend-cap";
      throw error;
    }
    const result = await chain.fund(address, amountPol);
    // A skipped top up spent nothing, so it counts nothing.
    // A real top up counts the full funded amount, which is a
    // conservative over count, see above.
    if (!result || result.skipped !== true) {
      const state = spendState();
      state.wei = (BigInt(state.wei || "0") + ethers.parseEther(String(amountPol))).toString();
      store.dirty = true;
    }
    return result;
  }

  // Signed challenge auth, v0.8. The producer wallet is the
  // producer controlled wallet bound to the email, not the
  // custodial producer wallet, which the producer never holds.
  function verifyBindSignature(email, authAddress, authSignature) {
    if (!ethers.isAddress(authAddress)) return false;
    let recovered;
    try {
      recovered = ethers.verifyMessage(authBindMessage(email, authAddress), authSignature);
    } catch {
      return false;
    }
    return recovered.toLowerCase() === String(authAddress).trim().toLowerCase();
  }
  function issueChallenge(email, producer) {
    const nonce = ethers.hexlify(ethers.randomBytes(16)).slice(2);
    const expiresAt = now() + CHALLENGE_TTL_MS;
    const message = authChallengeMessage(email, nonce, new Date(expiresAt).toISOString());
    store.authNonces.set(email, {
      nonce,
      message,
      expiresAt,
      authAddress: producer.authAddress,
    });
    store.dirty = true;
    return {
      nonce,
      message,
      expiresAt: new Date(expiresAt).toISOString(),
      authAddress: producer.authAddress,
      ttlSeconds: Math.floor(CHALLENGE_TTL_MS / 1000),
    };
  }
  // Returns null when the request is authenticated, or a fail
  // response object when it is not. A consumed nonce is deleted,
  // so a replayed signature fails with auth-invalid-nonce.
  function verifyAuth(body, email, producer) {
    if (!producer) {
      return fail(404, "maker-not-found", "This producer has no relayer maker account yet. Create one with /register-maker first.");
    }
    if (!producer.authAddress) {
      return fail(403, "auth-required", "This producer has no wallet bound to it yet. Bind one with POST /bind-auth, signing the bind message with the wallet, then call POST /auth-challenge and sign the challenge. An email address alone is not enough to write as this producer.");
    }
    const auth = body?.auth;
    if (!auth || typeof auth.nonce !== "string" || typeof auth.signature !== "string") {
      return fail(401, "auth-missing", "This write needs a signed challenge. Call POST /auth-challenge with this email, sign the returned message with the bound producer wallet, and send { auth: { nonce, signature } } with this request.");
    }
    const stored = store.authNonces.get(email);
    if (!stored || stored.nonce !== auth.nonce) {
      return fail(401, "auth-invalid-nonce", "Challenge nonce is unknown, already used, or was replaced by a newer challenge. Call POST /auth-challenge again and sign the fresh message.");
    }
    if (stored.expiresAt <= now()) {
      store.authNonces.delete(email);
      store.dirty = true;
      return fail(401, "auth-expired", "Challenge expired. Challenges live 10 minutes. Call POST /auth-challenge again and sign the fresh message.");
    }
    let recovered;
    try {
      recovered = ethers.verifyMessage(stored.message, auth.signature);
    } catch {
      return fail(401, "auth-invalid-signature", "Signature could not be read. Sign the exact challenge message with the bound producer wallet.");
    }
    if (recovered.toLowerCase() !== String(producer.authAddress).trim().toLowerCase()) {
      return fail(401, "auth-invalid-signature", "Signature is not from the producer wallet bound to this email. Only that wallet can write as this producer.");
    }
    store.authNonces.delete(email);
    store.dirty = true;
    return null;
  }

  // RELAYER_APPROVED_DOMAINS is an optional extra list only.
  // It is reported in health, and it never refuses a domain:
  // an empty list refuses nothing, and a domain not on the
  // list is approved automatically once its maker is Verified
  // or Certified, the domain matches the maker profile, and
  // the automatic checks do not fail. See isDomainAutoApproved.
  function isDomainListed(domain) {
    return approvedDomains.includes(String(domain || "").trim().toLowerCase());
  }

  function checkSerialFormat(serial) {
    if (!SERIAL_RE.test(serial)) {
      return "Serial must be 6 to 32 characters, letters A to Z plus digits 0 to 9.";
    }
    return null;
  }

  async function checkWalletChecksum(serial) {
    // A wallet style serial, 24 characters, must pass its checksum
    // before any chain call. Legacy serials skip this check.
    if (serial.length !== 24) return null;
    const parsed = await Identity.verifySerialChecksum(serial);
    if (parsed.format === "wallet" && parsed.checksumValid === false) {
      return "Serial checksum does not match. A typo or a forged serial fails this check.";
    }
    return null;
  }

  function validateProducerEmail(email, domain) {
    // Returns null when the email is fine, or { code, detail }.
    if (!EMAIL_RE.test(email)) {
      return { code: "invalid-email", detail: "Enter a valid company email address." };
    }
    if (domain && !email.endsWith("@" + domain)) {
      return { code: "invalid-email", detail: "The company email must be from the company domain you entered." };
    }
    // No allowlist check here any more: any company domain can
    // register. The domain is approved automatically later,
    // when the maker is Verified or Certified, the domain
    // matches the maker profile, and the automatic checks do
    // not fail. An Unverified maker gets a maker account and
    // nothing more, no Live batch and no Green, until then.
    return null;
  }

  async function createMaker(name, email, domain, companyPrefix, gs1Prefix, businessReg, authAddress, country) {
    // Creates the custodial producer wallet, funds it, and
    // registers it as a maker on chain from that wallet.
    // Funding goes through the daily spend cap, and a hit
    // throws an error with code daily-spend-cap, which the
    // caller maps to a 429.
    const wallet = ethers.Wallet.createRandom();
    await fundWithCap(wallet.address, MAKER_FUND_POL);
    const receipt = await chain.registerMaker(wallet, name);
    const producer = {
      name,
      email,
      domain,
      country: String(country || "").trim().toUpperCase(),
      companyPrefix,
      gs1Prefix: gs1Prefix || "",
      businessReg: businessReg || "",
      address: wallet.address,
      privateKey: wallet.privateKey,
      authAddress: authAddress ? String(authAddress).trim().toLowerCase() : null,
      createdAt: new Date(now()).toISOString(),
      makerTxHash: receipt.hash,
    };
    store.producers.set(email, producer);
    store.dirty = true;
    return { producer, wallet, receipt };
  }

  function producerWallet(producer) {
    return new ethers.Wallet(producer.privateKey);
  }

  async function handleRegisterMaker(body) {
    const name = String(body?.name || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const domain = String(body?.domain || "").trim().toLowerCase();
    const companyPrefix = String(body?.companyPrefix || "").trim().toUpperCase();
    const gs1Prefix = String(body?.gs1Prefix || "").trim();
    const businessReg = String(body?.businessReg || "").trim();
    const country = String(body?.country || "").trim().toUpperCase();
    const authAddress = String(body?.authAddress || "").trim();
    const authSignature = String(body?.authSignature || "").trim();
    if (!name || name.length > 64) {
      return fail(400, "invalid-maker-name", "Maker name is required, up to 64 characters.");
    }
    if (!domain) {
      return fail(400, "missing-domain", "Company domain is required.");
    }
    const emailError = validateProducerEmail(email, domain);
    if (emailError) {
      return fail(400, emailError.code, emailError.detail);
    }
    if (!PREFIX_RE.test(companyPrefix)) {
      return fail(400, "invalid-company-prefix", "Company prefix must be exactly 4 letters, A to Z.");
    }
    // Binding a producer wallet is optional at creation, but
    // when one is given it must be proven: the signature has to
    // recover to that address over the bind message. Without a
    // bound wallet the producer cannot write, see /bind-auth.
    if (authAddress || authSignature) {
      if (!authAddress || !authSignature) {
        return fail(400, "auth-bind-incomplete", "Binding a producer wallet needs both authAddress and authSignature. Sign the bind message with the wallet: TrueOrigin relayer: bind producer wallet, with this email and address.");
      }
      if (!verifyBindSignature(email, authAddress, authSignature)) {
        return fail(400, "auth-invalid-signature", "Bind signature is not from authAddress over the bind message. Sign the exact bind message with the wallet you want to bind.");
      }
    }
    const existing = store.producers.get(email);
    if (existing) {
      // A repeat call can bind a wallet to a producer that was
      // created unbound, which is the migration path for v0.6
      // producers. It never rebinds a producer that already
      // has a wallet bound, rotation needs /bind-auth.
      if (!existing.authAddress && authAddress) {
        existing.authAddress = authAddress.toLowerCase();
        store.dirty = true;
      }
      return ok({
        makerAddress: existing.address,
        alreadyRegistered: true,
        authAddress: existing.authAddress || null,
        txHash: existing.makerTxHash,
        explorerUrl: explorerTx(existing.makerTxHash),
        level: 0,
        note: "This producer already has a relayer maker account. Unverified, level 0, products show Amber until a human verifies this producer.",
        ...spendWarningJson(),
      });
    }
    let made;
    try {
      made = await createMaker(name, email, domain, companyPrefix, gs1Prefix, businessReg, authAddress || null, country);
    } catch (e) {
      if (e?.code === "daily-spend-cap") return fail(429, "daily-spend-cap", e.message);
      return fail(502, "maker-registration-failed", e?.message || "Maker registration failed on chain.");
    }
    return ok({
      makerAddress: made.producer.address,
      alreadyRegistered: false,
      authAddress: made.producer.authAddress || null,
      txHash: made.receipt.hash,
      explorerUrl: explorerTx(made.receipt.hash),
      level: 0,
      note: "Maker registered on chain through the relayer. Unverified, level 0. Submit verification evidence next, and wait for human review before any Live batch.",
      ...spendWarningJson(),
    });
  }

  async function handleAuthChallenge(body) {
    const email = String(body?.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      return fail(400, "invalid-email", "Enter a valid company email address.");
    }
    const producer = store.producers.get(email);
    if (!producer) {
      return fail(404, "maker-not-found", "This producer has no relayer maker account yet. Create one with /register-maker first.");
    }
    if (!producer.authAddress) {
      return fail(409, "auth-not-configured", "This producer has no wallet bound to it yet. Bind one with POST /bind-auth, signing the bind message with the wallet, then call /auth-challenge again.");
    }
    return ok(issueChallenge(email, producer));
  }

  async function handleBindAuth(body) {
    // Binds a producer controlled wallet to an email, by a
    // signature over the bind message. An unbound producer can
    // be bound by anyone holding the wallet being bound, which
    // is the bootstrap: the signature proves wallet control.
    // A bound producer can only be rebound with a signed
    // challenge from the currently bound wallet, plus a bind
    // signature from the new wallet, so knowing the email alone
    // can never steal a producer.
    const email = String(body?.email || "").trim().toLowerCase();
    const authAddress = String(body?.authAddress || "").trim();
    const authSignature = String(body?.authSignature || "").trim();
    if (!EMAIL_RE.test(email)) {
      return fail(400, "invalid-email", "Enter a valid company email address.");
    }
    if (!authAddress || !authSignature) {
      return fail(400, "auth-bind-incomplete", "Binding a producer wallet needs authAddress and authSignature. Sign the bind message with the wallet you want to bind.");
    }
    const producer = store.producers.get(email);
    if (!producer) {
      return fail(404, "maker-not-found", "This producer has no relayer maker account yet. Create one with /register-maker first.");
    }
    if (!verifyBindSignature(email, authAddress, authSignature)) {
      return fail(400, "auth-invalid-signature", "Bind signature is not from authAddress over the bind message. Sign the exact bind message with the wallet you want to bind.");
    }
    if (producer.authAddress) {
      if (producer.authAddress.toLowerCase() === authAddress.toLowerCase()) {
        return ok({ authAddress: producer.authAddress, alreadyBound: true, note: "This wallet is already bound to this producer." });
      }
      // Rotation: needs a signed challenge from the current
      // wallet as well, so a stranger cannot rebind the producer.
      const rotation = verifyAuth(body, email, producer);
      if (rotation) return rotation;
      producer.authAddress = authAddress.toLowerCase();
      store.dirty = true;
      return ok({ authAddress: producer.authAddress, alreadyBound: false, note: "Producer wallet rotated. The old wallet can no longer write as this producer." });
    }
    producer.authAddress = authAddress.toLowerCase();
    store.dirty = true;
    return ok({ authAddress: producer.authAddress, alreadyBound: false, note: "Producer wallet bound. Writes as this producer now need a signed challenge from this wallet." });
  }

  async function handleSubmitVerification(body) {
    // Moves a relayed maker to Pending, level 1, by submitting
    // the evidence pack hash on chain from the producer wallet.
    // Verification itself is human: only the owner can call
    // verifyMaker after reviewing the evidence. The relayer
    // never verifies a maker.
    const email = String(body?.email || "").trim().toLowerCase();
    const evidenceHash = String(body?.evidenceHash || "").trim();
    const legalName = String(body?.legalName || "").trim();
    const businessReg = String(body?.businessReg || "").trim();
    const gs1Prefix = String(body?.gs1Prefix || "").trim();
    const domain = String(body?.domain || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      return fail(400, "invalid-email", "Enter a valid company email address.");
    }
    if (!BYTES32_RE.test(evidenceHash)) {
      return fail(400, "invalid-evidence-hash", "Evidence hash must be a 32 byte hex hash, 0x plus 64 hex characters.");
    }
    if (!legalName || !businessReg || !gs1Prefix || !domain) {
      return fail(400, "missing-fields", "Legal name, business registration, GS1 company prefix, and domain are all required.");
    }
    if (!email.endsWith("@" + domain)) {
      return fail(400, "email-domain-mismatch", "The company email must be from the company domain you entered.");
    }
    const producer = store.producers.get(email);
    if (!producer) {
      return fail(404, "maker-not-found", "This producer has no relayer maker account yet. Create one with /register-maker first.");
    }
    const authError = verifyAuth(body, email, producer);
    if (authError) return authError;
    let receipt;
    try {
      receipt = await chain.requestVerification(
        producerWallet(producer),
        evidenceHash,
        legalName,
        businessReg,
        gs1Prefix,
        domain,
        email
      );
    } catch (e) {
      return fail(502, "verification-submit-failed", e?.message || "Verification submission failed on chain.");
    }
    producer.gs1Prefix = gs1Prefix;
    producer.businessReg = businessReg;
    store.dirty = true;
    return ok({
      txHash: receipt.hash,
      explorerUrl: explorerTx(receipt.hash),
      level: 1,
      note: "Verification evidence submitted. Maker is now Pending, level 1. A human reviewer must check the evidence before the owner can mark this maker Verified. Products still show Amber, never Green, until then.",
    });
  }

  async function handleClaimPrefix(body) {
    // Claims a company prefix on chain from the producer wallet,
    // with domain and GS1 proof hashes. A prefix owned by
    // another maker is rejected by the contract and by the
    // relayer, and the real company must file a dispute instead.
    // A producer without a GS1 licence can still claim, with
    // the free TrueOrigin ID as proof: the fallback GTIN, in the
    // GS1 02 restricted circulation range, derived from the
    // maker identity, is filed as the proof identifier instead
    // of a GS1 prefix, and the response says so plainly. The
    // owner, when approving the claim, checks the fallback
    // derivation, not a GS1 licence, for that claim.
    const email = String(body?.email || "").trim().toLowerCase();
    const companyPrefix = String(body?.companyPrefix || "").trim().toUpperCase();
    const gs1Prefix = String(body?.gs1Prefix || "").trim();
    if (!EMAIL_RE.test(email)) {
      return fail(400, "invalid-email", "Enter a valid company email address.");
    }
    if (!PREFIX_RE.test(companyPrefix)) {
      return fail(400, "invalid-company-prefix", "Company prefix must be exactly 4 letters, A to Z.");
    }
    const producer = store.producers.get(email);
    if (!producer) {
      return fail(404, "maker-not-found", "This producer has no relayer maker account yet. Create one with /register-maker first.");
    }
    const authError = verifyAuth(body, email, producer);
    if (authError) return authError;
    let owner;
    try {
      owner = await chain.getPrefixOwner(companyPrefix);
    } catch (e) {
      return fail(502, "prefix-check-failed", e?.message || "Could not read the prefix owner from the chain.");
    }
    const zero = "0x0000000000000000000000000000000000000000";
    if (owner && owner.toLowerCase() !== zero && owner.toLowerCase() !== producer.address.toLowerCase()) {
      return fail(409, "prefix-already-claimed", `Company prefix ${companyPrefix} is already owned by another maker. A second claim is rejected. File a dispute with /dispute-prefix, with trademark and GS1 proof, and the owner will resolve it.`);
    }
    const domainProofHash = ethers.keccak256(ethers.toUtf8Bytes(producer.domain + "|" + email));
    // The proof identifier is the GS1 prefix when the producer
    // has one, or the fallback GTIN when they do not. The
    // fallback GTIN is derived from the maker identity, in the
    // GS1 02 restricted circulation range, and it is not a GS1
    // licence. The proof hash covers whichever identifier was
    // used, so the owner can check it when approving the claim.
    const proofIdentifier = gs1Prefix || producer.gs1Prefix || generateFallbackGtin({ companyName: producer.name, businessNumber: producer.businessReg || "", country: producer.country || "" });
    const verificationPath = (gs1Prefix || producer.gs1Prefix) ? "gs1" : "trueorigin-free-id";
    const gs1ProofHash = ethers.keccak256(ethers.toUtf8Bytes(proofIdentifier + "|" + (producer.businessReg || "")));
    let receipt;
    try {
      receipt = await chain.claimCompanyPrefix(
        producerWallet(producer),
        companyPrefix,
        proofIdentifier,
        domainProofHash,
        gs1ProofHash
      );
    } catch (e) {
      return fail(502, "prefix-claim-failed", e?.message || "Prefix claim failed on chain.");
    }
    producer.companyPrefix = companyPrefix;
    if (gs1Prefix || producer.gs1Prefix) producer.gs1Prefix = gs1Prefix || producer.gs1Prefix;
    store.dirty = true;
    return ok({
      txHash: receipt.hash,
      explorerUrl: explorerTx(receipt.hash),
      companyPrefix,
      owner: producer.address,
      verificationPath,
      fallbackGtin: verificationPath === "trueorigin-free-id" ? proofIdentifier : null,
      note: verificationPath === "trueorigin-free-id"
        ? `Company prefix ${companyPrefix} claimed by this maker with the free TrueOrigin ID, fallback GTIN ${proofIdentifier}, not a GS1 licence. A prefix is tied to the company domain and the business registration, and a second claim for the same prefix is rejected.`
        : `Company prefix ${companyPrefix} claimed by this maker. A prefix is tied to the GS1 company prefix, the company domain, and the business registration, and a second claim for the same prefix is rejected.`,
    });
  }

  async function handleDisputePrefix(body) {
    // Files a dispute claim against a prefix owned by someone
    // else, from the producer wallet. Resolving the dispute is
    // owner only: an upheld dispute moves the prefix to the
    // claimant and deactivates the squatter maker and every
    // product they registered, so their scans show Red.
    const email = String(body?.email || "").trim().toLowerCase();
    const companyPrefix = String(body?.companyPrefix || "").trim().toUpperCase();
    const proofHash = String(body?.proofHash || "").trim();
    if (!EMAIL_RE.test(email)) {
      return fail(400, "invalid-email", "Enter a valid company email address.");
    }
    if (!PREFIX_RE.test(companyPrefix)) {
      return fail(400, "invalid-company-prefix", "Company prefix must be exactly 4 letters, A to Z.");
    }
    if (!BYTES32_RE.test(proofHash)) {
      return fail(400, "invalid-proof-hash", "Proof hash must be a 32 byte hex hash, 0x plus 64 hex characters, covering trademark and GS1 proof.");
    }
    const producer = store.producers.get(email);
    if (!producer) {
      return fail(404, "maker-not-found", "This producer has no relayer maker account yet. Create one with /register-maker first.");
    }
    const disputeAuthError = verifyAuth(body, email, producer);
    if (disputeAuthError) return disputeAuthError;
    let receipt;
    try {
      receipt = await chain.claimPrefix(producerWallet(producer), companyPrefix, proofHash);
    } catch (e) {
      return fail(502, "dispute-file-failed", e?.message || "Dispute filing failed on chain. The prefix may never have been claimed, may already be yours, or a dispute may already be open for it.");
    }
    return ok({
      txHash: receipt.hash,
      explorerUrl: explorerTx(receipt.hash),
      companyPrefix,
      note: "Dispute filed on chain. Only the owner can resolve it. If the dispute is upheld, the prefix moves to this maker, and the squatter maker and every product they registered are deactivated, so their scans show Red.",
    });
  }

  // v0.8-verify automatic checks, wired into the relayer. Called
  // before a Live batch, after the level and prefix gates. A check
  // that fails rejects the batch, with the failing checks in the
  // response. A check that is manual does not block a maker a human
  // already verified, but it is recorded in the review queue for a
  // human to look at, and it is returned in the response, so the
  // producer sees exactly what still needs a human. The relayer
  // never verifies a maker itself: only the owner calls
  // verifyMaker or certifyMaker, after human review.
  function addReviewEntry(entry) {
    const id = `RQ-${Date.now().toString(36)}-${Math.floor(Math.random() * 0xffff).toString(16).padStart(4, "0")}`;
    const record = {
      id,
      status: "open",
      createdAt: new Date(now()).toISOString(),
      decidedAt: null,
      decision: null,
      note: "",
      ...entry,
    };
    store.reviewQueue.push(record);
    store.dirty = true;
    return record;
  }

  function requireOperator(body) {
    if (!operatorKey) {
      return fail(503, "operator-key-not-configured", "The relayer operator key is not set. The operator sets RELAYER_OPERATOR_KEY before the review queue can be read or decided.");
    }
    if (String(body?.operatorKey || "") !== operatorKey) {
      return fail(401, "operator-auth-failed", "The operator key does not match. The review queue is operator only.");
    }
    return null;
  }

  async function runVerificationForBatch({ producer, gtin, domainToken, labId, labSignature, mode, vatNumber, lei, usState, ticker }) {
    // Lab attestation, when supplied, must verify against the lab
    // registry before anything else. A bad attestation rejects
    // the batch, because a faked lab result must never earn
    // Certified. No attestation supplied is fine, it just means
    // the maker is not claiming Certified on this batch.
    let labAttestation = false;
    if (labId || labSignature) {
      const checked = verifyLabAttestation({ labId, makerAddress: producer.address, signature: labSignature });
      if (!checked.valid) {
        return { ok: false, error: fail(403, "lab-attestation-invalid", checked.reason), verification: null };
      }
      labAttestation = { verified: true, labId: checked.labId, labName: checked.labName, reason: checked.reason };
    }
    const input = {
      makerAddress: producer.address,
      companyName: producer.name,
      country: producer.country || "",
      businessNumber: producer.businessReg || "",
      domain: producer.domain,
      email: producer.email,
      domainToken: domainToken || "",
      brand: producer.name,
      labAttestation,
      // v0.9.1: optional registry numbers, supplied by the
      // producer on the batch form. VAT number for an EU maker,
      // LEI for any company that has one, US state of
      // incorporation, and stock ticker for a US public company.
      // All are optional, and a missing one is manual, never a
      // pass and never a fail on its own.
      vatNumber: vatNumber || "",
      lei: lei || "",
      usState: usState || "",
      ticker: ticker || "",
    };
    let result;
    if (producer.gs1Prefix) {
      input.gtin = gtin;
      input.gs1CompanyPrefix = producer.gs1Prefix;
      result = await runAllChecks(input, {
        companiesHouseKey,
        openCorporatesToken,
        fetch: globalThis.fetch,
        gs1Lookup: checksOverrides.gs1Lookup,
        registryLookup: checksOverrides.registryLookup,
        trademarkResults: checksOverrides.trademarkResults,
        txtRecords: checksOverrides.txtRecords,
        dnsFetch: checksOverrides.dnsFetch,
      });
    } else {
      // No GS1 licence: the free TrueOrigin ID path. The fallback
      // GTIN is derived from the maker identity, in the GS1
      // restricted circulation range, and the scan says so plainly.
      input.gtin = generateFallbackGtin({ companyName: producer.name, businessNumber: producer.businessReg || "", country: producer.country || "" });
      result = await runFallbackChecks(input, {
        companiesHouseKey,
        openCorporatesToken,
        fetch: globalThis.fetch,
        registryLookup: checksOverrides.registryLookup,
        trademarkResults: checksOverrides.trademarkResults,
        txtRecords: checksOverrides.txtRecords,
        dnsFetch: checksOverrides.dnsFetch,
      });
    }
    return { ok: true, error: null, verification: result };
  }

  async function handleRegisterBatch(body) {
    const email = String(body?.email || "").trim().toLowerCase();
    const makerName = String(body?.makerName || body?.maker || "").trim();
    const makerLocation = String(body?.makerLocation || "").trim();
    const product = String(body?.product || "").trim();
    const gtin = String(body?.gtin || "").trim();
    const batch = String(body?.batch || "").trim();
    const produced = String(body?.produced || "").trim();
    const labResult = String(body?.labResult || "").trim();
    const companyPrefix = String(body?.companyPrefix || "").trim().toUpperCase();
    const productPrefix = String(body?.productPrefix || "").trim().toUpperCase();
    const packType = String(body?.packType || "box").trim().toLowerCase();
    const count = parseInt(body?.count, 10);
    const domain = String(body?.domain || "").trim().toLowerCase();
    // Live is the default. Test mode exists so a producer can
    // try the flow, but a test batch is marked test only and its
    // products show Amber, never Green.
    const mode = String(body?.mode || "live").trim().toLowerCase() === "test" ? "test" : "live";

    if (!EMAIL_RE.test(email)) {
      return fail(400, "invalid-email", "Enter a valid company email address.");
    }
    const emailDomain = email.split("@")[1] || "";
    if (domain && domain !== emailDomain) {
      return fail(400, "email-domain-mismatch", "The company email must be from the domain you entered.");
    }
    // No allowlist gate here any more: an empty
    // RELAYER_APPROVED_DOMAINS refuses nothing. The domain is
    // checked automatically below, against the maker profile
    // on chain, the maker level, and the automatic checks.
    if (!makerName || !product || !makerLocation || !batch) {
      return fail(400, "missing-fields", "Maker name, maker location, product name, and batch are all required.");
    }
    if (!Identity.validateGTIN(gtin)) {
      return fail(400, "invalid-gtin", "GTIN check digit does not match. A GTIN is 14 digits with a valid check digit.");
    }
    if (!PREFIX_RE.test(companyPrefix) || !PREFIX_RE.test(productPrefix)) {
      return fail(400, "invalid-prefix", "Company prefix and product prefix must each be exactly 4 letters, A to Z.");
    }
    if (!Identity.isValidPackType(packType)) {
      return fail(400, "invalid-pack-type", "Pack type must be one of: " + Object.keys(Identity.packTypes).join(", ") + ". An unknown pack type is never treated as a box.");
    }
    if (!Number.isInteger(count) || count < 1 || count > 20) {
      return fail(400, "invalid-count", "Count must be 1 to 20 units per batch.");
    }
    const expiry = parseExpiry(body?.expiry);
    if (!expiry || expiry.unix * 1000 <= now()) {
      return fail(400, "invalid-expiry", "Expiry must be a date in the future.");
    }

    // Find the producer maker account, and authenticate the
    // caller as that producer, before any gas is spent. There
    // is no auto create without proof any more: a batch for an
    // unknown email needs a bind in the same call, a signature
    // over the bind message from the wallet being bound, so
    // knowing an email alone can never create a producer for
    // it or register batches as it. A known producer needs a
    // signed challenge from its bound wallet.
    let producer = store.producers.get(email);
    let wallet;
    let makerTxHash = null;
    if (!producer) {
      const authAddress = String(body?.authAddress || "").trim();
      const authSignature = String(body?.authSignature || "").trim();
      if (!authAddress || !authSignature || !verifyBindSignature(email, authAddress, authSignature)) {
        return fail(403, "auth-required", "This producer has no relayer maker account yet, and no wallet was bound in this call. Create one with /register-maker first, binding a producer wallet with a signed bind message, or include authAddress and authSignature for that wallet in this call. An email address alone is not enough to register a batch.");
      }
      try {
        const made = await createMaker(makerName, email, emailDomain, companyPrefix, "", "", authAddress);
        producer = made.producer;
        wallet = made.wallet;
        makerTxHash = made.receipt.hash;
      } catch (e) {
        if (e?.code === "daily-spend-cap") return fail(429, "daily-spend-cap", e.message);
        return fail(502, "maker-registration-failed", e?.message || "Maker registration failed on chain.");
      }
    } else {
      const authError = verifyAuth(body, email, producer);
      if (authError) return authError;
      wallet = producerWallet(producer);
    }
    // Automatic domain check, part 1: the email domain must
    // match the domain recorded for this maker at registration.
    // A maker cannot register batches for a different domain
    // than the one it registered with.
    if (producer.domain && producer.domain !== emailDomain) {
      return fail(403, "domain-mismatch", `The company email domain ${emailDomain} does not match the domain ${producer.domain} recorded for this maker. Register a maker for ${emailDomain} first, or use the email for ${producer.domain}.`);
    }

    // Verification check, before any gas is spent. This is the
    // v0.4 gate, and the relayer enforces it, never bypasses it.
    let level = 0;
    try {
      level = await chain.getMakerLevel(producer.address);
      const isMaker = await chain.isMaker(producer.address);
      if (!isMaker) {
        addReviewEntry({
          type: "maker-deactivated",
          makerAddress: producer.address,
          email,
          evidenceHash: null,
          checks: [],
          recommendation: "Unverified",
          note: "A deactivated maker tried to register a batch. If the maker appeals, the owner reviews the evidence and can reinstate with reactivateMaker, then verifyMaker. See docs/REVIEW.md.",
        });
        return fail(403, "maker-deactivated", "This maker was deactivated on chain, after a claim or a fraud finding. It cannot register new products. If this maker appeals, the owner reviews the evidence and can reinstate it with reactivateMaker, then verifyMaker. See docs/REVIEW.md.");
      }
    } catch (e) {
      return fail(502, "maker-check-failed", e?.message || "Could not read the maker record from the chain.");
    }
    if (mode === "live") {
      if (level < 2) {
        return fail(403, "maker-not-verified", `Maker is ${["Unverified", "Pending", "Verified", "Certified"][level] || "Unverified"}, level ${level}. A Live batch needs a Verified or Certified maker, level 2 or 3. Submit verification evidence with /submit-verification, and wait for a human reviewer and the owner to verify this maker. Unverified makers get Amber in Live mode, never a full Green, even through the relayer. Use mode test to try the flow without a Green.`);
      }
      // Automatic domain check, part 2: the domain is approved
      // automatically when the maker is Verified or Certified,
      // the domain matches the maker profile domain on chain,
      // and the automatic checks below do not fail. The profile
      // domain is read from the views contract when the chain
      // adapter provides it; a maker that never submitted
      // verification evidence has no profile domain yet, so the
      // relayer store domain is used instead, and the level
      // gate above still applies.
      let profileDomain = producer.domain || "";
      try {
        if (typeof chain.getMakerProfile === "function") {
          const profile = await chain.getMakerProfile(producer.address);
          if (profile && profile.domain) profileDomain = String(profile.domain).trim().toLowerCase();
        }
      } catch (e) {
        return fail(502, "maker-profile-check-failed", e?.message || "Could not read the maker profile from the chain.");
      }
      if (!isDomainAutoApproved({ level, profileDomain, emailDomain, checksFailed: false })) {
        return fail(403, "domain-mismatch", `The domain ${emailDomain} does not match the maker profile domain ${profileDomain || "(none)"} on chain for this maker. A domain is approved automatically only when it matches the maker profile domain, the maker is Verified or Certified, and the automatic checks do not fail. Check the domain submitted with the verification evidence.`);
      }
      // A Live batch also needs the company prefix to be owned
      // by this maker on chain. A scammer who registers first
      // with a real company name gets no prefix and no Live
      // batch. A prefix owned by another maker is a dispute,
      // not a batch.
      let owner;
      try {
        owner = await chain.getPrefixOwner(companyPrefix);
      } catch (e) {
        return fail(502, "prefix-check-failed", e?.message || "Could not read the prefix owner from the chain.");
      }
      const zero = "0x0000000000000000000000000000000000000000";
      if (!owner || owner.toLowerCase() === zero) {
        return fail(403, "prefix-not-claimed", `Company prefix ${companyPrefix} has not been claimed by this maker. Claim it first with /claim-prefix, with domain and GS1 proof. A prefix is tied to the GS1 company prefix, the company domain, and the business registration, checked by a human reviewer.`);
      }
      if (owner.toLowerCase() !== producer.address.toLowerCase()) {
        return fail(409, "prefix-already-claimed", `Company prefix ${companyPrefix} is owned by another maker. A second claim is rejected. File a dispute with /dispute-prefix, with trademark and GS1 proof, and the owner will resolve it. An upheld dispute deactivates the squatter maker and their products.`);
      }
    }

    // Automatic verification checks, v0.8-verify, Live batches
    // only. The maker is already Verified by a human, level 2 or
    // 3, and owns the prefix. This is a second, automatic re-check
    // against GS1, the country business registry, domain control,
    // and the lab registry. A failed check rejects the batch. A
    // manual check does not block the batch, because a human
    // already verified this maker, but it is recorded in the
    // review queue for a human to look at, and returned in the
    // response. Test mode skips this gate and says so.
    let verification = { ran: false, reason: "Test mode does not run the automatic verification checks." };
    if (mode === "live") {
      const checked = await runVerificationForBatch({
        producer,
        gtin,
        domainToken: String(body?.domainToken || ""),
        labId: String(body?.labId || ""),
        labSignature: String(body?.labSignature || ""),
        mode,
        vatNumber: String(body?.vatNumber || ""),
        lei: String(body?.lei || ""),
        usState: String(body?.usState || ""),
        ticker: String(body?.ticker || ""),
      });
      if (!checked.ok) return checked.error;
      verification = checked.verification;
      producer.lastVerification = verification;
      store.dirty = true;
      if (verification.checks.some((c) => c.result === "fail")) {
        addReviewEntry({
          type: "verification-failed",
          makerAddress: producer.address,
          email,
          evidenceHash: null,
          checks: verification.checks,
          recommendation: verification.recommendation,
          note: `Live batch rejected: an automatic check failed for ${producer.name}. A human must look at the failing check before this maker registers again.`,
        });
        return fail(403, "verification-check-failed", `An automatic verification check failed for ${producer.name}: ${verification.checks.filter((c) => c.result === "fail").map((c) => `${c.check}: ${c.reason}`).join(" ")} A human reviewer must look at this before the batch can be registered. The failure is recorded in the review queue.`);
      }
      if (verification.humanReviewRequired) {
        addReviewEntry({
          type: "verification-manual",
          makerAddress: producer.address,
          email,
          evidenceHash: null,
          checks: verification.checks,
          recommendation: verification.recommendation,
          note: `Live batch allowed for an already Verified maker, but ${verification.checks.filter((c) => c.result === "manual").map((c) => c.check).join(", ")} still need a human look.`,
        });
      }
    }

    // Rate limit, checked after auth and after the verification
    // gate, so an unauthenticated caller cannot burn a real
    // producer quota, and a rejected batch costs no quota.
    const emailLimit = emailBatchLimiter.check("batch:" + email);
    if (!emailLimit.allowed) {
      return fail(429, "rate-limited", `Too many batch registrations from this email. Try again in ${emailLimit.retryAfterSeconds} seconds.`);
    }

    // Fund the producer wallet for the batch when it is low.
    // The relayer pays gas from its own test wallet, through
    // the producer wallet, so the producer pays nothing. The
    // daily spend cap is checked first, and a hit rejects the
    // batch before any gas is spent.
    try {
      await fundWithCap(producer.address, BATCH_FUND_POL);
    } catch (e) {
      if (e?.code === "daily-spend-cap") return fail(429, "daily-spend-cap", e.message);
      return fail(502, "funding-failed", e?.message || "The relayer could not fund the producer wallet with test POL. The relayer wallet may need a fresh faucet claim.");
    }

    let serials;
    try {
      serials = await Identity.generateWalletSerials(companyPrefix, productPrefix, count);
    } catch (e) {
      return fail(400, "serial-generation-failed", e?.message || "Serial generation failed.");
    }
    const checks = await Promise.all(serials.map((s) => Identity.verifySerialChecksum(s)));
    if (checks.some((c) => !c.checksumValid)) {
      return fail(500, "serial-checksum-failed", "A generated serial failed its own checksum check. Nothing was registered.");
    }
    const concealedCodes = Identity.generateConcealedCodes(count);
    const concealedHashes = await Promise.all(
      serials.map((s, i) => Identity.concealedCodeHash(s, concealedCodes[i]))
    );

    const packInfo = Identity.packTypeInfo(packType);
    const productInfo = {
      name: product,
      maker: makerName,
      makerLocation,
      gtin,
      batch,
      produced,
      expiry: expiry.text,
      labResult,
      certificates: [],
    };
    const units = [];
    for (let i = 0; i < serials.length; i++) {
      const serial = serials[i];
      const json = canonicalBirthJson(productInfo, serial);
      const productHash = ethers.keccak256(ethers.toUtf8Bytes(json));
      const messageHash = keccakAbi(
        ["string", "string", "bytes32", "string", "uint64", "address", "uint256"],
        [gtin, serial, productHash, batch, expiry.unix, contractAddress, CHAIN_ID]
      );
      const signature = await wallet.signMessage(ethers.getBytes(messageHash));
      units.push({
        gtin,
        serial,
        productHash,
        batch,
        expiry: expiry.unix,
        signature,
        // v0.9.2 self-audit fix: the hash goes on chain with the
        // batch, so a concealed check can be proved against it.
        // Before this fix the hash lived only in the relayer
        // store, and the concealed check burned the flag with no
        // proof through the legacy recordScan path. Identity
        // returns plain hex, no 0x prefix, and ethers needs the
        // 0x prefix for a bytes32, so prefix it here. The store
        // keeps the plain hex form, which verifyConcealedCode
        // compares against.
        concealedCodeHash: concealedHashes[i].startsWith("0x") ? concealedHashes[i] : "0x" + concealedHashes[i],
      });
      // Duplicate guard, before any gas is spent.
      const used = await chain.isSerialUsed(gtin, serial);
      if (used.exists) {
        return fail(409, "serial-already-registered", `Serial ${serial} is already registered on chain. Nothing was registered.`);
      }
    }

    let receipt;
    try {
      receipt = await chain.registerBatchWithConcealed(wallet, units);
    } catch (e) {
      return fail(502, "batch-registration-failed", e?.message || "Batch registration failed on chain.");
    }
    for (let i = 0; i < serials.length; i++) {
      store.concealedHashes.set(serials[i], concealedHashes[i]);
      // A bare serial carries no GTIN, so record which GTIN
      // each serial was registered under, for /resolve-serial.
      store.serialGtins.set(serials[i], gtin);
    }
    store.dirty = true;

    const concealed = serials.map((s, i) => ({
      serial: s,
      concealedCode: concealedCodes[i],
      concealedCodeHash: concealedHashes[i],
      packType: packInfo.id,
      placement: packInfo.placement,
    }));
    return ok({
      mode,
      testOnly: mode === "test",
      // The verdict this batch earns under the v0.4 rule. A
      // test batch and an Unverified maker are Amber, never
      // Green, and only a Live batch from a Verified or
      // Certified maker with its own prefix is Green.
      verdict: productVerdict({ level, mode, prefixOwned: mode === "live", deactivated: false }),
      serials,
      concealedCodes,
      concealedCodeHashes: concealedHashes,
      concealed,
      packType: packInfo.id,
      placement: packInfo.placement,
      factoryInstruction: packInfo.factoryInstruction,
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber ?? null,
      explorerUrl: explorerTx(receipt.hash),
      contract: contractAddress,
      makerAddress: producer.address,
      makerLevel: level,
      makerTxHash,
      // v0.8-verify: the automatic checks that ran for this
      // batch, or { ran: false } in test mode. A failed check
      // rejects the batch before this point, so a response here
      // means no check failed. Manual checks are listed for a
      // human to look at, and are recorded in the review queue.
      verification,
      record: {
        ...productInfo,
        serials,
        packType: packInfo.id,
        packPlacement: packInfo.placement,
        packFactoryInstruction: packInfo.factoryInstruction,
        concealedCodes: concealed,
        productHashes: units.map((u) => u.productHash),
        contract: contractAddress,
        registerTx: receipt.hash,
        registerBlock: receipt.blockNumber ?? null,
        makerAddress: producer.address,
      },
      note:
        mode === "test"
          ? "Test batch registered through the relayer. Test only: products show Amber, never Green, because the maker is not Verified for a Live batch."
          : "Live batch registered through the relayer. Maker is Verified, and the company prefix is owned by this maker, so shoppers can see Green.",
      ...spendWarningJson(),
    });
  }

  async function handleRecordScan(body) {
    const gtin = String(body?.gtin || "").trim();
    const serial = String(body?.serial || "").trim().toUpperCase();
    const place = String(body?.place || "").trim();
    const formatError = checkSerialFormat(serial);
    if (formatError) return fail(400, "invalid-serial", formatError);
    if (!gtin) {
      return fail(400, "missing-gtin", "A chain scan needs GTIN plus serial.");
    }
    if (!Identity.validateGTIN(gtin)) {
      return fail(400, "invalid-gtin", "GTIN check digit does not match.");
    }
    const walletError = await checkWalletChecksum(serial);
    if (walletError) return fail(400, "checksum-mismatch", walletError);
    let used;
    try {
      used = await chain.isSerialUsed(gtin, serial);
    } catch (e) {
      return fail(502, "chain-read-failed", e?.message || "Could not read the chain.");
    }
    if (!used.exists) {
      return fail(404, "not-registered", "This serial is not registered on TrueOrigin.");
    }
    let receipt;
    try {
      receipt = await chain.recordScan(gtin, serial, place, false);
    } catch (e) {
      return fail(502, "scan-record-failed", e?.message || "Scan recording failed on chain.");
    }
    return ok({
      scanCount: receipt.scanCount,
      txHash: receipt.hash,
      explorerUrl: explorerTx(receipt.hash),
    });
  }

  async function handleUseConcealed(body) {
    const gtin = String(body?.gtin || "").trim();
    const serial = String(body?.serial || "").trim().toUpperCase();
    const code = String(body?.code || "").trim().toUpperCase();
    const place = String(body?.place || "").trim();
    const packType = String(body?.packType || "box").trim().toLowerCase();
    const serialLimit = serialConcealedLimiter.check("concealed:" + serial);
    if (!serialLimit.allowed) {
      return fail(429, "rate-limited", `Too many concealed code attempts for this serial. Try again in ${serialLimit.retryAfterSeconds} seconds.`);
    }
    if (!gtin || !Identity.validateGTIN(gtin)) {
      return fail(400, "invalid-gtin", "A concealed check needs a valid GTIN plus serial.");
    }
    const formatError = checkSerialFormat(serial);
    if (formatError) return fail(400, "invalid-serial", formatError);
    if (!CONCEALED_RE.test(code)) {
      return fail(400, "invalid-concealed-code", "A concealed code is 8 characters, letters A to Z plus digits 0 to 9.");
    }
    if (!Identity.isValidPackType(packType)) {
      return fail(400, "invalid-pack-type", "Pack type must be one of: " + Object.keys(Identity.packTypes).join(", ") + ". An unknown pack type is never treated as a box.");
    }
    const walletError = await checkWalletChecksum(serial);
    if (walletError) return fail(400, "checksum-mismatch", walletError);

    // The chain is the source of truth for used state. A second
    // use is rejected before any gas is spent.
    let used;
    try {
      used = await chain.isSerialUsed(gtin, serial);
    } catch (e) {
      return fail(502, "chain-read-failed", e?.message || "Could not read the chain.");
    }
    if (!used.exists) {
      return fail(404, "not-registered", "This serial is not registered on TrueOrigin.");
    }
    if (used.concealedUsed || store.usedConcealed.has(serial)) {
      return fail(409, "already-used", "This concealed code was already used. A genuine unopened pack shows First use. This one has been used before, so do not trust it as new.");
    }
    // The chain is the source of truth for used state and for the
    // concealed code hash. A second use is rejected before any gas
    // is spent. Since v0.9.2 the contract is also the authority on
    // the code itself: recordScanWithConcealed checks
    // sha256(serial "|" code) against the hash stored on chain, so
    // a wrong code, or a unit with no stored hash, reverts and
    // changes nothing. The relayer store hash below is only a fast
    // pre-check, so a wrong code never spends gas.
    let hashVerified = null;
    const expectedHash = store.concealedHashes.get(serial);
    if (expectedHash) {
      const matches = await Identity.verifyConcealedCode(serial, code, expectedHash);
      if (!matches) {
        return fail(400, "concealed-mismatch", "The code you entered does not match the code recorded for this serial. Check the code and try again. If it still fails, the product may be fake.");
      }
      hashVerified = true;
    } else {
      // No local hash: the batch may have been registered through
      // a wallet, which stores the hash on chain since v0.9.2.
      // Ask the chain whether a hash is stored there. When there
      // is none, the code cannot be checked at all: do not treat
      // it as a first use, and say so plainly. The maker can store
      // the hash with setConcealedCodeHash before first use, from
      // the confidential code list for the batch.
      let hasHash;
      try {
        hasHash = await chain.hasConcealedCodeHash(gtin, serial);
      } catch (e) {
        return fail(502, "chain-read-failed", e?.message || "Could not read the chain.");
      }
      if (!hasHash) {
        return fail(409, "no-concealed-hash", "This unit was registered without a concealed code hash on chain, so the code cannot be checked. Do not treat it as a first use. Ask the maker to store the hash for this serial, or check the public QR again when the record is published.");
      }
      hashVerified = true;
    }
    let receipt;
    try {
      receipt = await chain.recordScanWithConcealed(gtin, serial, place, code);
    } catch (e) {
      const message = String(e?.message || e);
      if (message.includes("NoConcealedHash")) {
        return fail(409, "no-concealed-hash", "This unit was registered without a concealed code hash on chain, so the code cannot be checked. Do not treat it as a first use. Ask the maker to store the hash for this serial, or check the public QR again when the record is published.");
      }
      if (message.includes("ProofMismatch")) {
        return fail(400, "concealed-mismatch", "The code you entered does not match the code recorded for this serial. Check the code and try again. If it still fails, the product may be fake.");
      }
      return fail(502, "concealed-record-failed", e?.message || "Concealed use recording failed on chain.");
    }
    if (receipt.concealedAlreadyUsed) {
      return fail(409, "already-used", "This concealed code was already used on chain.");
    }
    store.usedConcealed.add(serial);
    store.dirty = true;
    return ok({
      status: "first-use",
      hashVerified,
      scanCount: receipt.scanCount,
      txHash: receipt.hash,
      explorerUrl: explorerTx(receipt.hash),
      note: "Concealed code checks out against the hash stored on chain, and its first use is now recorded on chain, so any other shopper will see Already used.",
    });
  }

  // v0.8-verify review queue and lab registry endpoints. The
  // queue is operator only: the operator key is set with
  // RELAYER_OPERATOR_KEY and sent in the JSON body as
  // operatorKey. Without the key the endpoints answer 503, so a
  // deployed relayer with no operator key has no review queue
  // access at all. Decisions are recorded here; the on chain
  // calls, verifyMaker, unverifyMaker, deactivateMaker, and
  // reactivateMaker, are owner actions, made from the review
  // page or the owner wallet, see docs/REVIEW.md. The relayer
  // never verifies a maker itself.
  function handleReviewQueue(body) {
    const authError = requireOperator(body);
    if (authError) return authError;
    return ok({
      entries: store.reviewQueue,
      open: store.reviewQueue.filter((e) => e.status === "open").length,
      total: store.reviewQueue.length,
    });
  }

  function handleReviewDecision(body) {
    const authError = requireOperator(body);
    if (authError) return authError;
    const id = String(body?.id || "").trim();
    const decision = String(body?.decision || "").trim().toLowerCase();
    const note = String(body?.note || "").trim();
    if (!["approve", "reject", "reinstate"].includes(decision)) {
      return fail(400, "invalid-decision", "Decision must be approve, reject, or reinstate.");
    }
    const entry = store.reviewQueue.find((e) => e.id === id);
    if (!entry) return fail(404, "review-entry-not-found", `No review queue entry with id ${id}.`);
    entry.status = decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "reinstated";
    entry.decision = decision;
    entry.note = note;
    entry.decidedAt = new Date(now()).toISOString();
    store.dirty = true;
    const nextStep =
      decision === "approve"
        ? "On chain next step, owner only: call verifyMaker for this maker address, after re-checking the evidence. The maker must be Pending with a non-zero evidence hash, see docs/REVIEW.md."
        : decision === "reinstate"
          ? "On chain next step, owner only: call reactivateMaker for this maker address, which restores it to Pending, then call verifyMaker after re-checking the evidence. A prefix taken away by an upheld dispute is not restored, the maker must claim a prefix again."
          : "On chain next step, owner only: if the maker is Verified, call unverifyMaker, or deactivateMaker with a reason for a proven fraud finding. The decision is recorded here either way.";
    return ok({ entry, nextStep });
  }

  function handleVerifyLab(body) {
    const result = verifyLabAttestation({
      labId: String(body?.labId || ""),
      makerAddress: String(body?.makerAddress || ""),
      signature: String(body?.signature || ""),
    });
    return ok({ ...result, lab: getLab(body?.labId || "") });
  }

  function handleRegisterLab(body) {
    const authError = requireOperator(body);
    if (authError) return authError;
    let entry;
    try {
      entry = registerLab({
        id: body?.id,
        name: body?.name,
        country: body?.country,
        accreditationBody: body?.accreditationBody,
        accreditationNumber: body?.accreditationNumber,
        publicKey: body?.publicKey,
      });
    } catch (e) {
      return fail(400, "invalid-lab", e?.message || "Lab entry is invalid.");
    }
    store.labs.set(entry.id, entry);
    store.dirty = true;
    return ok({ lab: entry, note: "Lab added to the registry. Add a lab only after a human checked its ISO/IEC 17025 accreditation with the issuing body." });
  }

  /* Serial to GTIN resolution, v0.9.3. POST /resolve-serial
     answers the scan page, which only has a bare serial when
     a shopper typed it or tapped a bare serial button. The
     contract is keyed by GTIN plus serial, so the page needs
     the GTIN before it can query the chain. This endpoint
     only knows serials this relayer registered, in
     store.serialGtins. A serial it does not know is a 404,
     never a guess, and the scan page then tries the serials
     the site itself published, or tells the shopper plainly
     to add the GTIN. No auth, no gas, read only. */
  function handleResolveSerial(body) {
    const serial = String(body?.serial || "").trim().toUpperCase();
    if (!serial) {
      return fail(400, "missing-serial", "Send a serial in the serial field.");
    }
    const formatError = checkSerialFormat(serial);
    if (formatError) {
      return fail(400, "invalid-serial", formatError);
    }
    const gtin = store.serialGtins.get(serial);
    if (!gtin) {
      return fail(404, "serial-not-found", "This relayer does not know that serial. It was not registered through this relayer, so no GTIN can be resolved for it here. Try the serials the site published, or add the GTIN from the full QR link.");
    }
    return ok({ ok: true, serial, gtin, source: "relayer" });
  }

  /* Free record hosting, v0.9. POST /publish-record stores a
     public birth record in the relayer store, free, no key, no
     IPFS account. This is NOT IPFS, and the response says so.
     The record is keyed by the product hash when the caller
     sends one (the keccak256 hash stored on chain), otherwise
     by the hash of the JSON sent. Concealed codes are stripped
     and never stored. Limit: 100 KB per record, 1,000 records
     in the store. GET /record/<hash> serves it back, free, no
     key, no account, so a shopper can fetch it from the site. */
  function handlePublishRecord(body) {
    const record = body?.record;
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      return fail(400, "invalid-record", "Send a birth record object in the record field.");
    }
    if (record.concealedCodes || record.concealedCode) {
      return fail(400, "invalid-record", "Do not send concealed codes to the relayer store. Send the public record only, with concealed code hashes, never the codes.");
    }
    const cleanRecord = {};
    for (const k of Object.keys(record)) {
      if (k === "concealedCodes" || k === "concealedCode") continue;
      cleanRecord[k] = record[k];
    }
    const json = JSON.stringify(cleanRecord);
    if (json.length > 100 * 1024) {
      return fail(400, "record-too-large", "A birth record must be 100 KB or less. This one is larger, check it for extra fields.");
    }
    if (store.records.size >= 1000 && !store.records.has(body?.hash || "")) {
      return fail(429, "record-store-full", "The free relayer record store holds 1,000 records and is full. The operator must prune old records, or the producer must publish to IPFS with a free key instead.");
    }
    let hash = String(body?.hash || cleanRecord.productHash || "").trim();
    if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) {
      hash = ethers.keccak256(ethers.toUtf8Bytes(json));
    }
    store.records.set(hash.toLowerCase(), cleanRecord);
    store.dirty = true;
    return ok({
      ok: true,
      hash: hash.toLowerCase(),
      url: "/record/" + hash.toLowerCase(),
      storage: "relayer",
      note: "Stored free in the relayer store, NOT on IPFS. Shoppers can fetch it from this URL with no key and no account. For a permanent public copy, publish the same record to IPFS with a free Pinata or web3.storage key, see docs/IPFS.md.",
    });
  }

  function handleGetRecord(hash) {
    const key = String(hash || "").trim().toLowerCase();
    if (!/^0x[0-9a-f]{64}$/.test(key)) {
      return fail(400, "invalid-hash", "A record hash is 0x plus 64 hex characters.");
    }
    const record = store.records.get(key);
    if (!record) {
      return fail(404, "record-not-found", "No birth record with that hash is in the free relayer store. Ask the maker to publish it, to IPFS or through the relayer, and check again.");
    }
    return ok({ record, storage: "relayer", note: "This record is hosted free in the relayer store, NOT on IPFS." });
  }

  async function handle(method, path, body, ip, origin) {
    const clean = String(path || "/").replace(/\/+$/, "") || "/";
    // CORS, v0.8. A browser Origin that is not on the allowlist
    // gets 403 before anything else, and no CORS headers. A
    // request with no Origin header is not a browser request.
    if (origin && !isOriginAllowed(origin, allowedOrigins)) {
      return fail(403, "origin-not-allowed", `Origin ${origin} is not allowed to use this relayer. Browser requests must come from ${allowedOrigins.join(", ")}.`);
    }
    if (method === "GET" && (clean === "/" || clean === "/health")) {
      const spend = spendStatus();
      return ok({
        service: "trueorigin-relayer",
        version: RELAYER_VERSION,
        chainId: CHAIN_ID,
        contract: contractAddress,
        explorerUrl: explorerAddress(contractAddress),
        makerAddress: chain.relayerAddress || null,
        approvedDomains: "automatic",
        approvedDomainsMode: "automatic",
        approvedDomainsListed: approvedDomains,
        domainApproval: "A domain is approved automatically when its maker is Verified or Certified on chain, the domain matches the maker profile domain on chain, and the automatic checks do not fail. No manual allowlist step, no redeploy per domain.",
        authRequired: true,
        spendDay: spend.day,
        spendTodayPol: spend.usedPol,
        dailySpendCapPol: spend.capPol,
        dailySpendRemainingPol: spend.remainingPol,
        ...spendWarningJson(),
      });
    }
    if (method === "GET" && clean.startsWith("/record/")) {
      return handleGetRecord(clean.slice("/record/".length));
    }
    if (method !== "POST") {
      return fail(405, "method-not-allowed", "Use POST with a JSON body.");
    }
    const ipLimit = ipLimiter.check("ip:" + (ip || "unknown"));
    if (!ipLimit.allowed) {
      return fail(429, "rate-limited", `Too many requests from this address. Try again in ${ipLimit.retryAfterSeconds} seconds.`);
    }
    if (clean === "/register-maker") return handleRegisterMaker(body);
    if (clean === "/auth-challenge") return handleAuthChallenge(body);
    if (clean === "/bind-auth") return handleBindAuth(body);
    if (clean === "/submit-verification") return handleSubmitVerification(body);
    if (clean === "/claim-prefix") return handleClaimPrefix(body);
    if (clean === "/dispute-prefix") return handleDisputePrefix(body);
    if (clean === "/register-batch") return handleRegisterBatch(body);
    if (clean === "/record-scan") return handleRecordScan(body);
    if (clean === "/use-concealed") return handleUseConcealed(body);
    if (clean === "/review-queue") return handleReviewQueue(body);
    if (clean === "/review-decision") return handleReviewDecision(body);
    if (clean === "/verify-lab-attestation") return handleVerifyLab(body);
    if (clean === "/register-lab") return handleRegisterLab(body);
    if (clean === "/publish-record") return handlePublishRecord(body);
    if (clean === "/resolve-serial") return handleResolveSerial(body);
    return fail(404, "not-found", `No relayer endpoint at ${clean}. Endpoints are /register-maker, /auth-challenge, /bind-auth, /submit-verification, /claim-prefix, /dispute-prefix, /register-batch, /record-scan, /use-concealed, /review-queue, /review-decision, /verify-lab-attestation, /register-lab, /publish-record, and /resolve-serial.`);
  }

  return {
    handle,
    store,
    spendStatus,
    config: { approvedDomains, contractAddress, allowedOrigins, dailySpendCapPol },
  };
}
