const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const env = { KAKAO_CHANNEL_PUBLIC_ID: '_test', KAKAO_CHANNEL_ADMIN_KEY: 'secret', NEXT_PUBLIC_SUPABASE_URL: 'https://db.example', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'public', SUPABASE_SECRET_KEY: 'db-secret' };
function load(file, overrides = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, require, process: { env }, URLSearchParams, URL, Request, Response, AbortSignal, ...overrides });
  return exports;
}
test('channel redirect works without login, database or admin credentials', async () => {
  const server = load('lib/waitlistServer.ts', { process: { env: { KAKAO_CHANNEL_PUBLIC_ID: '_test' } } });
  const route = load('app/api/waitlist/route.ts', { require: () => server });
  const result = await route.GET(new Request('https://app.example/api/waitlist?user_id=private'));
  assert.equal(result.status, 307);
  assert.equal(result.headers.get('location'), 'https://pf.kakao.com/_test');
  assert.equal(result.headers.get('referrer-policy'), 'no-referrer');
});
test('missing or invalid channel never redirects to untrusted input', async () => {
  for (const id of ['', 'https://evil.example']) {
    const server = load('lib/waitlistServer.ts', { process: { env: { KAKAO_CHANNEL_PUBLIC_ID: id } } });
    const route = load('app/api/waitlist/route.ts', { require: () => server });
    const result = await route.GET(new Request('https://app.example/api/waitlist'));
    assert.equal(result.headers.get('location'), 'https://app.example/waitlist');
  }
});
test('legacy signup cannot store data or return a successful subscription', async () => {
  const route = load('app/api/waitlist/route.ts', { require: () => ({}) });
  const result = await route.POST();
  assert.equal(result.status, 410);
  assert.equal((await result.json()).subscribed, undefined);
});
