const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const assert = require("node:assert/strict");
const { test } = require("node:test");

const env = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SECRET_KEY: "sb_secret_test",
};

function load(file, overrides = {}) {
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, {
    exports, process: { env: { ...env } }, URLSearchParams, Uint8Array,
    ...overrides,
  });
  return exports;
}

test("server data, credit, payment and storage requests use secret apikey without Bearer", async () => {
  const requests = [];
  const api = load("lib/supabaseServer.ts", {
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => url.includes("/rpc/") ? 1 : [{ user_id: "user", illustration_credits: 2 }] };
    },
  });
  assert.equal(api.isSupabaseConfigured(), true);
  await api.fetchUserEntitlement("user");
  await api.grantSeason1PassEntitlement({ userId: "user", illustrationCredits: 2 });
  assert.equal(await api.consumeUserIllustrationCredit("user"), 1);
  await api.recordVerifiedPayment({ orderId: "order", userId: "user", productCode: "pass", amount: 3900, provider: "kakaopay", paymentKey: "payment" });
  await api.uploadNovelIllustrationToStorage({ userId: "user", characterId: "character", buffer: Buffer.from("image"), contentType: "image/webp", ext: "webp" });
  assert.equal(requests.length, 6);
  for (const { options } of requests) {
    assert.equal(options.headers.apikey, env.SUPABASE_SECRET_KEY);
    assert.equal(options.headers.Authorization, undefined);
  }
});

test("user verification preserves the user JWT and uses the publishable apikey", async () => {
  const api = load("lib/supabaseServer.ts", {
    fetch: async (_url, options) => {
      assert.equal(options.headers.apikey, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
      assert.equal(options.headers.Authorization, "Bearer user-jwt");
      return { ok: true, json: async () => ({ id: "user" }) };
    },
  });
  const user = await api.getSupabaseUserFromRequest(new Request("https://app.example", { headers: { cookie: "sb-access-token=user-jwt" } }));
  assert.equal(user.id, "user");
  assert.equal(await api.getSupabaseUserFromRequest(new Request("https://app.example")), null);
  assert.equal(load("lib/supabaseServer.ts", { process: { env: { ...env, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" } } }).isSupabaseConfigured(), false);
});

test("magic link and refresh use publishable key; user lookup keeps its JWT", async () => {
  const requests = [];
  const storage = new Map();
  const api = load("lib/authClient.ts", {
    require: (name) => {
      if (name === "./analytics") return { track: () => {}, recordCompletedLogin: () => {} };
      throw new Error(`unexpected require: ${name}`);
    },
    window: {
      location: { origin: "https://app.example", protocol: "https:", search: "", hash: "#access_token=user-jwt&refresh_token=refresh&expires_in=0" },
      localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    },
    document: { cookie: "" },
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => url.includes("/user") ? { email: "test@example.com" } : { access_token: "new-jwt", refresh_token: "new-refresh", expires_in: 3600 } };
    },
  });
  assert.equal(api.isAuthConfigured(), true);
  await api.sendLoginLink("test@example.com", "/play?pass=resume");
  await api.completeLoginFromUrl();
  assert.equal(await api.ensureFreshSession(), true);
  assert.equal(requests.length, 3);
  for (const { options } of requests) {
    assert.equal(options.headers.apikey, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
    assert.equal(JSON.stringify(options).includes(env.SUPABASE_SECRET_KEY), false);
  }
  assert.equal(requests[0].options.headers.Authorization, undefined);
  assert.equal(requests[1].options.headers.Authorization, "Bearer user-jwt");
  assert.equal(requests[2].options.headers.Authorization, undefined);
});
