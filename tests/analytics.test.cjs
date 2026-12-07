const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const { test } = require('node:test');

function setup(url = 'https://you-re-next.vercel.app/', storage = new Map()) {
  const exports = {};
  const window = {
    location: new URL(url),
    sessionStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
  };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/analytics.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, window, process: { env: { NEXT_PUBLIC_GA_MEASUREMENT_ID: 'G-TEST' } }, URLSearchParams });
  return { api: exports, window, storage, events: () => (window.dataLayer || []).map(args => Array.from(args)) };
}

test('QA stays excluded across navigation and OAuth return, including page views', () => {
  const test = setup('https://you-re-next.vercel.app/?utm_source=qa&utm_medium=verification');
  assert.equal(test.api.initializeAnalytics(), false);
  test.window.location = new URL('https://you-re-next.vercel.app/play');
  test.api.track('episode_start');
  assert.equal(test.api.initializeAnalytics(), false);
  assert.deepEqual(test.events(), []);
  assert.equal(setup('http://localhost:3000').api.initializeAnalytics(), false);
  assert.equal(setup('https://you-re-next.vercel.app/?analytics_test=1').api.initializeAnalytics(), false);
});

test('real campaign is collected, early clicks are queued and initialization is idempotent', () => {
  const test = setup('https://you-re-next.vercel.app/?utm_source=youtube&utm_medium=organic_social');
  test.api.track('trial_click', { source: 'hero' });
  assert.equal(test.api.initializeAnalytics(), true);
  test.api.initializeAnalytics();
  assert.equal(test.events().filter(event => event[0] === 'config').length, 1);
  assert.equal(test.events().filter(event => event[1] === 'trial_click').length, 1);
});

test('login is sent once on the destination and callback never initializes GA', () => {
  const callback = setup('https://you-re-next.vercel.app/auth/callback#access_token=secret');
  assert.equal(callback.api.initializeAnalytics(), false);
  callback.api.recordCompletedLogin('kakao');
  const destination = setup('https://you-re-next.vercel.app/play', callback.storage);
  destination.api.initializeAnalytics();
  assert.equal(destination.events().filter(event => event[1] === 'login').length, 1);
  const reload = setup('https://you-re-next.vercel.app/play', callback.storage);
  reload.api.initializeAnalytics();
  assert.equal(reload.events().filter(event => event[1] === 'login').length, 0);
  assert.equal(JSON.stringify(destination.events()).includes('secret'), false);
});

test('rewinds and reloads do not inflate first-message and completion counts; replays count', () => {
  const test = setup();
  test.api.initializeAnalytics();
  for (let i = 0; i < 2; i++) test.api.trackMilestone('first_message', 'run-1', { episode: 1 });
  assert.equal(test.events().filter(event => event[1] === 'first_message').length, 1);
  const reload = setup(undefined, test.storage);
  reload.api.initializeAnalytics();
  reload.api.trackMilestone('first_message', 'run-1', { episode: 1 });
  reload.api.trackMilestone('first_message', 'run-2', { episode: 1 });
  assert.equal(reload.events().filter(event => event[1] === 'first_message').length, 1);
});

test('a milestone queued before initialization is not marked delivered until dispatch', () => {
  const test = setup();
  test.api.trackMilestone('first_message', 'early-run', { episode: 1 });
  test.api.trackMilestone('first_message', 'early-run', { episode: 1 });
  assert.equal(test.storage.has('ny-ga-first_message-early-run'), false);
  test.api.initializeAnalytics();
  assert.equal(test.events().filter(event => event[1] === 'first_message').length, 1);
  assert.equal(test.storage.get('ny-ga-first_message-early-run'), '1');
});

test('failed dispatch does not permanently suppress a milestone retry', () => {
  for (const event of ['first_message', 'episode_end']) {
    const test = setup();
    test.api.initializeAnalytics();
    const dispatch = test.window.gtag;
    test.window.gtag = () => { throw new Error('tag unavailable'); };
    test.api.trackMilestone(event, 'retry-run', { episode: 1 });
    assert.equal(test.storage.has(`ny-ga-${event}-retry-run`), false);
    test.window.gtag = dispatch;
    test.api.trackMilestone(event, 'retry-run', { episode: 1 });
    test.api.trackMilestone(event, 'retry-run', { episode: 1 });
    assert.equal(test.events().filter(row => row[1] === event).length, 1);
  }
});

test('excluded QA milestones do not create sent markers', () => {
  const test = setup('https://you-re-next.vercel.app/?analytics_test=1');
  test.api.trackMilestone('first_message', 'qa-run', { episode: 1 });
  assert.equal(test.storage.has('ny-ga-first_message-qa-run'), false);
  assert.deepEqual(test.events(), []);
});
