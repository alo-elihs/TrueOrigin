// TrueOrigin relayer, Cloudflare Workers entry point, v0.8.
// Deploy with Wrangler, see docs/RELAYER.md. No card is needed
// for a free Cloudflare account. The Worker uses the same
// handler as the local Node server, so the API is identical.
//
// Secrets, set with `npx wrangler secret put`:
// - RELAYER_PRIVATE_KEY, the relayer test wallet key. Never put
//   it in code, never log it, never return it in a response.
// - RELAYER_STORE_KEY, 64 hex characters, the store encryption
//   key. Generate one with `node relayer/backup.mjs keygen`.
//   Without it the KV store is written as plaintext, which is
//   local testing only. Never put it in code either.
// - COMPANIES_HOUSE_KEY, v0.8-verify: the free UK Companies
//   House REST API key. Server side only, never in the browser
//   or in GitHub. Without it the UK registry check is manual.
// - RELAYER_OPERATOR_KEY, v0.8-verify: any strong random string
//   the operator invents. It guards the review queue and the lab
//   registry, and is sent in the JSON body as operatorKey.
// Vars, in wrangler.toml:
// - AMOY_RPC_URL, CONTRACT_ADDRESS, RELAYER_APPROVED_DOMAINS,
//   RELAYER_ALLOWED_ORIGINS, RELAYER_DAILY_SPEND_CAP_POL.
//
// Store: producer wallets and concealed code hashes must live
// somewhere the Worker can read again on the next request. The
// Worker keeps them in Workers KV when a RELAYER_KV binding
// exists, encrypted at rest with RELAYER_STORE_KEY when one is
// set. Rate limits, daily spend, and auth challenge nonces live
// in the same store, so they survive a cold start too. Memory
// alone does not survive between requests on a cold start, so a
// live deployment needs the KV binding. KV contents hold
// private keys: treat the KV namespace as secret, never share
// it, never log it.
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

const STORE_KEY = "relayer-store-v1";

async function loadStore(env) {
  if (env.RELAYER_KV) {
    try {
      const text = await env.RELAYER_KV.get(STORE_KEY);
      if (!text) return createStore();
      if (isEncryptedStoreText(text)) {
        if (!env.RELAYER_STORE_KEY) {
          throw new Error("Store is encrypted but RELAYER_STORE_KEY is not set. Run: npx wrangler secret put RELAYER_STORE_KEY");
        }
        return deserializeStore(await decryptStoreText(text, env.RELAYER_STORE_KEY));
      }
      return deserializeStore(text);
    } catch (e) {
      console.error("Could not load relayer store from KV:", e?.message || e);
      throw e;
    }
  }
  return createStore();
}

async function saveStore(env, store) {
  if (!store.dirty) return;
  if (env.RELAYER_KV) {
    try {
      const plaintext = serializeStore(store);
      const text = env.RELAYER_STORE_KEY
        ? await encryptStoreText(plaintext, env.RELAYER_STORE_KEY)
        : plaintext;
      await env.RELAYER_KV.put(STORE_KEY, text);
      store.dirty = false;
    } catch (e) {
      console.error("Could not save relayer store to KV:", e?.message || e);
    }
  }
}

export default {
  async fetch(request, env, ctx) {
    const allowedOrigins = parseAllowedOrigins(env.RELAYER_ALLOWED_ORIGINS || "");
    const origin = request.headers.get("origin") || null;
    const cors = corsHeadersFor(origin, allowedOrigins);
    if (origin && !cors) {
      return new Response(
        JSON.stringify({ ok: false, error: "origin-not-allowed", detail: `Origin ${origin} is not allowed to use this relayer.` }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }
    const headers = {
      ...(cors || {}),
      "Content-Type": "application/json",
    };
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    let body = null;
    if (request.method === "POST") {
      try {
        const text = await request.text();
        body = text.trim() ? JSON.parse(text) : null;
      } catch {
        return new Response(
          JSON.stringify({ ok: false, error: "bad-json", detail: "Request body is not valid JSON." }),
          { status: 400, headers }
        );
      }
    }
    const ip =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    let result;
    try {
      if (!env.RELAYER_PRIVATE_KEY) {
        throw new Error("RELAYER_PRIVATE_KEY secret is not set. Run: npx wrangler secret put RELAYER_PRIVATE_KEY");
      }
      const chain = createLiveChain({
        rpcUrl: env.AMOY_RPC_URL,
        privateKey: env.RELAYER_PRIVATE_KEY,
        contractAddress: env.CONTRACT_ADDRESS || undefined,
      });
      await chain.checkChainId();
      const store = await loadStore(env);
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
        // v0.8-verify: server side secrets only, see the header
        // comment above. Never in the browser or in GitHub.
        companiesHouseKey: env.COMPANIES_HOUSE_KEY || undefined,
        // v0.9.1: free OpenCorporates token, server side only.
        // Without it the OpenCorporates path is manual, never a
        // pass. A free token is at opencorporates.com/api_accounts/new.
        openCorporatesToken: env.OPENCORPORATES_API_TOKEN || undefined,
        operatorKey: env.RELAYER_OPERATOR_KEY || undefined,
      });
      const url = new URL(request.url);
      result = await relayer.handle(request.method, url.pathname, body, ip, origin);
      if (ctx?.waitUntil) {
        ctx.waitUntil(saveStore(env, store));
      } else {
        await saveStore(env, store);
      }
    } catch (e) {
      console.error("Relayer error:", e?.message || e);
      result = {
        status: 500,
        json: { ok: false, error: "internal-error", detail: e?.message || "Relayer failed. Try again." },
      };
    }
    return new Response(JSON.stringify(result.json), {
      status: result.status,
      headers,
    });
  },
};
