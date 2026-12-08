// TrueOrigin relayer, local Node server, v0.8.
// Run: cp relayer/.env.example relayer/.env, fill it in, then
//   npm run relayer
// Serves the relayer on http://localhost:8787 by default, plain
// Node http, no framework, no paid service. Producer wallets
// and concealed code hashes are stored in relayer/data.json,
// which holds private keys, is gitignored, and must never be
// shared or committed. In v0.8 the store is encrypted at rest
// with AES-256-GCM when RELAYER_STORE_KEY is set, see
// relayer/store-crypto.mjs and docs/RELAYER.md. Without the key
// the store is written as plaintext and the server warns at
// startup: local testing only. The relayer private key comes from
// relayer/.env only, and is never printed or logged.
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createRelayer,
  createStore,
  serializeStore,
  deserializeStore,
  parseAllowedOrigins,
  corsHeadersFor,
} from "./handler.mjs";
import {
  encryptStoreText,
  decryptStoreText,
  isEncryptedStoreText,
} from "./store-crypto.mjs";
import { createLiveChain } from "./chain.mjs";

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
  const fromFile = loadEnvFile(resolve(root, ".env"));
  return { ...fromFile, ...process.env };
}

async function loadStore(dataFile, storeKey) {
  try {
    const text = readFileSync(dataFile, "utf8");
    if (isEncryptedStoreText(text)) {
      if (!storeKey) {
        throw new Error("Store is encrypted but RELAYER_STORE_KEY is not set. Set it in relayer/.env and restart.");
      }
      return deserializeStore(await decryptStoreText(text, storeKey));
    }
    if (storeKey) {
      console.log("Store is plaintext from v0.6. It will be encrypted with RELAYER_STORE_KEY on the next save.");
    }
    return deserializeStore(text);
  } catch (e) {
    if (e?.code === "ENOENT") return createStore();
    throw e;
  }
}

export async function startRelayerServer(options) {
  const env = options?.env || loadEnv();
  const port = parseInt(options?.port || env.RELAYER_PORT || "8787", 10);
  const dataFile = resolve(
    root,
    env.RELAYER_DATA_FILE || "data.json"
  );
  const storeKey = (env.RELAYER_STORE_KEY || "").trim() || null;
  const allowedOrigins = parseAllowedOrigins(env.RELAYER_ALLOWED_ORIGINS || "");
  const chain = options?.chain || createLiveChain({
    rpcUrl: env.AMOY_RPC_URL,
    privateKey: env.RELAYER_PRIVATE_KEY,
    contractAddress: env.CONTRACT_ADDRESS || undefined,
  });
  const store = options?.store || (await loadStore(dataFile, storeKey));
  const approvedDomains = (env.RELAYER_APPROVED_DOMAINS || "")
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean);
  const relayer = createRelayer({
    chain,
    store,
    approvedDomains,
    allowedOrigins,
    dailySpendCapPol: env.RELAYER_DAILY_SPEND_CAP_POL || undefined,
    // v0.8-verify: both are server side secrets only, never in
    // the browser or in GitHub. The Companies House key is a free
    // REST API key from developer.company-information.service.gov.uk.
    // The operator key is any strong random string the operator
    // invents, used only for the review queue and lab registry.
    companiesHouseKey: env.COMPANIES_HOUSE_KEY || undefined,
    // v0.9.1: free OpenCorporates token, server side only.
    // Without it the OpenCorporates path is manual, never a
    // pass. A free token is at opencorporates.com/api_accounts/new.
    openCorporatesToken: env.OPENCORPORATES_API_TOKEN || undefined,
    operatorKey: env.RELAYER_OPERATOR_KEY || undefined,
  });

  async function saveStore() {
    if (!store.dirty) return;
    try {
      mkdirSync(dirname(dataFile), { recursive: true });
      const plaintext = serializeStore(store);
      const text = storeKey ? await encryptStoreText(plaintext, storeKey) : plaintext;
      writeFileSync(dataFile, text);
      store.dirty = false;
    } catch (e) {
      console.error("Could not save relayer store:", e.message);
    }
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    const origin = req.headers.origin || null;
    const cors = corsHeadersFor(origin, allowedOrigins);
    if (origin && !cors) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "origin-not-allowed", detail: `Origin ${origin} is not allowed to use this relayer.` }));
      return;
    }
    if (cors) {
      for (const [key, value] of Object.entries(cors)) res.setHeader(key, value);
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    let raw = "";
    try {
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 256 * 1024) {
          res.writeHead(413, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "body-too-large", detail: "Request body is over 256 KB." }));
          return;
        }
      }
    } catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "bad-body", detail: "Could not read the request body." }));
      return;
    }
    let body = null;
    if (raw.trim()) {
      try {
        body = JSON.parse(raw);
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "bad-json", detail: "Request body is not valid JSON." }));
        return;
      }
    }
    const ip =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      "unknown";
    let result;
    try {
      result = await relayer.handle(req.method, url.pathname, body, ip, origin);
    } catch (e) {
      console.error("Relayer error:", req.method, url.pathname, e?.message || e);
      result = { status: 500, json: { ok: false, error: "internal-error", detail: "Relayer failed. Try again." } };
    }
    await saveStore();
    res.writeHead(result.status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(result.json));
  });

  return new Promise((resolveServer, rejectServer) => {
    server.on("error", rejectServer);
    server.listen(port, async () => {
      try {
        await chain.checkChainId();
      } catch (e) {
        server.close();
        rejectServer(e);
        return;
      }
      console.log(`TrueOrigin relayer v0.8 listening on http://localhost:${port}`);
      console.log(`Chain: Polygon Amoy, contract ${chain.contractAddress}`);
      console.log(`Relayer wallet: ${chain.relayerAddress}`);
      console.log(`Approved domains: automatic, v0.8.1${approvedDomains.length ? ` (extra list: ${approvedDomains.join(", ")})` : " (no extra list, empty refuses nothing)"}`);
      console.log(`Allowed origins: ${allowedOrigins.join(", ")}`);
      console.log(`Daily spend cap: ${relayer.config.dailySpendCapPol} POL`);
      if (!storeKey) {
        console.log("WARNING: RELAYER_STORE_KEY is not set, so the store is written as plaintext. Local testing only. Set the key before any real use.");
      } else {
        console.log("Store: encrypted at rest with RELAYER_STORE_KEY.");
      }
      console.log(`Store: ${dataFile}`);
      resolveServer(server);
    });
  });
}

const isMain =
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  startRelayerServer().catch((e) => {
    console.error("Relayer failed to start:", e?.message || e);
    process.exit(1);
  });
}
