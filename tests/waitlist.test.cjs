const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const { test } = require('node:test');
function load(file, overrides = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, require, process: { env: { NEXT_PUBLIC_SUPABASE_URL:'https://db.example', SUPABASE_SECRET_KEY:'test' } }, URL, Request, Response, AbortSignal, ...overrides });
  return exports;
}
const server = load('lib/waitlistServer.ts');
const valid = {email:' Person@Example.com ',consent:true,source:'landing'};
function route({ save = async()=>{}, limited = false } = {}) {
  return load('app/api/waitlist/route.ts', { require: name => {
    if(name.endsWith('waitlistServer')) return {...server, saveEmailWaitlist:save};
    if(name.endsWith('rateLimit')) return {checkRateLimit:()=>({allowed:!limited,retryAfterSeconds:60})};
    if(name.endsWith('aiServer')) return {
      validateOrigin:r=>{if(r.headers.get('origin') !== 'https://app.example') throw new Error();},
      readRequest:async(r,max)=>{const s=await r.text();if(s.length>max)throw new Error();return JSON.parse(s);}
    };
    return require(name);
  }});
}
function req(body=valid,origin='https://app.example') {return new Request('https://app.example/api/waitlist',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});}
test('normalizes email and requires explicit consent without login',()=>{
  const d=server.WaitlistSchema.parse(valid);
  assert.equal(d.email,'person@example.com');assert.equal(d.intent,'season_pass');
  for(const v of [{...valid,email:'invalid'},{...valid,consent:false},{...valid,consent:undefined},{...valid,characterId:'untrusted'},{...valid,intent:'newsletter'}]) assert.equal(server.WaitlistSchema.safeParse(v).success,false);
});
test('stores only validated data and reports success after storage',async()=>{
  let saved;
  const r=await route({save:async d=>{saved=d;}}).POST(req({...valid,user_id:'forged'}));
  assert.equal(r.status,200);assert.equal((await r.json()).subscribed,true);
  assert.equal(saved.email,'person@example.com');assert.equal(saved.user_id,undefined);
});
test('database failure never reports subscription success or private detail',async()=>{
  const r=await route({save:async()=>{throw new Error('secret');}}).POST(req());
  assert.equal(r.status,503);const text=await r.text();assert.ok(!text.includes('secret'));assert.ok(!text.includes('subscribed'));
});
test('rejects invalid consent, cross-origin requests and excessive requests without saving',async()=>{
  let writes=0;const save=async()=>{writes++;};
  assert.equal((await route({save}).POST(req({...valid,consent:false}))).status,400);
  assert.equal((await route({save}).POST(req(valid,'https://evil.example'))).status,403);
  assert.equal((await route({save,limited:true}).POST(req())).status,429);
  assert.equal((await route({save}).POST(req({...valid,padding:'x'.repeat(3000)}))).status,400);
  assert.equal(writes,0);
});
test('storage uses atomic email+intent deduplication and does not request returned email',async()=>{
  let call;
  const s=load('lib/waitlistServer.ts',{fetch:async(...args)=>{call=args;return new Response(null,{status:201});}});
  await s.saveEmailWaitlist(server.WaitlistSchema.parse(valid));
  assert.ok(call[0].endsWith('on_conflict=email,intent'));
  assert.equal(call[1].headers.Prefer,'resolution=ignore-duplicates,return=minimal');
  assert.equal(JSON.parse(call[1].body).consent_version,'email-launch-2026-12-07');
});
test('missing configuration and database errors reject storage',async()=>{
  const missing=load('lib/waitlistServer.ts',{process:{env:{}}});
  await assert.rejects(missing.saveEmailWaitlist(server.WaitlistSchema.parse(valid)));
  const failed=load('lib/waitlistServer.ts',{fetch:async()=>new Response(null,{status:500})});
  await assert.rejects(failed.saveEmailWaitlist(server.WaitlistSchema.parse(valid)));
});
test('old channel URLs lead to email signup page',async()=>{
  const r=await route().GET(new Request('https://app.example/api/waitlist'));
  assert.equal(r.headers.get('location'),'https://app.example/waitlist');
});
