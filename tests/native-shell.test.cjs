const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('typescript');

function load(rel, mocks = {}) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(js, { exports, URL, URLSearchParams, require: p => { if (!(p in mocks)) throw Error(p); return mocks[p]; } });
  return exports;
}

const ORIGIN = { APP_ORIGIN: 'https://shoppinglog.store' };

test('web screen only accepts first-party paths', () => {
  const { safeWebPath } = load('src/lib/webSession.ts', { './externalLinks': ORIGIN });
  assert.equal(safeWebPath('/charge'), '/charge');
  assert.equal(safeWebPath('/price-log/coupang/123?x=1'), '/price-log/coupang/123?x=1');
  for (const bad of ['//evil.com', 'https://evil.com', 'javascript:alert(1)', '/a"b', undefined, 42, ['/x']]) {
    assert.equal(safeWebPath(bad), '/', String(bad));
  }
});

test('session sync writes the token only on the app origin and clears it on logout', () => {
  const { sessionSyncScript } = load('src/lib/webSession.ts', { './externalLinks': ORIGIN });
  const run = (script, origin, initial) => {
    const store = new Map(initial ? [['sl_token', initial]] : []);
    const calls = [];
    vm.runInNewContext(script, {
      location: { origin, reload() { calls.push('reload'); } },
      localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
      sessionStorage: { removeItem() {} },
      fetch: (url) => { calls.push(url); return { finally: fn => fn() }; },
    });
    return { token: store.get('sl_token'), calls };
  };
  assert.equal(run(sessionSyncScript('abc'), 'https://shoppinglog.store').token, 'abc');
  assert.equal(run(sessionSyncScript('abc'), 'https://sites.google.com').token, undefined);
  const out = run(sessionSyncScript(null), 'https://shoppinglog.store', 'old');
  assert.equal(out.token, undefined);
  assert.equal(out.calls.join(), '/api/auth/logout,reload');
  assert.equal(run(sessionSyncScript(null), 'https://shoppinglog.store').calls.length, 0);
});

test('auth deep links forward only code/state to the native login screen', () => {
  const { redirectSystemPath } = load('src/app/+native-intent.tsx');
  assert.equal(redirectSystemPath({ path: 'webview://auth?code=c&state=s&new=1' }), '/login?code=c&state=s');
  assert.equal(redirectSystemPath({ path: 'webview://auth?token=raw' }), '/');
  assert.equal(redirectSystemPath({ path: 'not a url' }), '/');
});

test('outbound shop clicks are recorded by the server before opening the final URL', async () => {
  const opened = [];
  const calls = [];
  class ApiError extends Error { constructor(status, detail) { super(detail); this.status = status; this.detail = detail; } }
  let reply = async () => ({ url: 'https://www.gmarket.co.kr/?p_data=1' });
  const { openShop, goPathForShop } = load('src/lib/outbound.ts', {
    './api': { ApiError, api: (p, o) => { calls.push([p, o]); return reply(); } },
    './externalLinks': { openExternalUrl: async u => { opened.push(u); } },
  });
  assert.equal(goPathForShop({ slug: 'toss', url: '/go/toss' }), '/go/toss');
  assert.equal(goPathForShop({ slug: 'gmarket', url: 'https://x' }), '/go/gmarket');
  assert.equal((await openShop('/go/gmarket')).result, 'opened');
  assert.equal(calls[0][0], '/go/gmarket?format=json');
  assert.equal(opened.join(), 'https://www.gmarket.co.kr/?p_data=1');
  assert.equal((await openShop('https://evil.com')).result, 'failed');
  reply = async () => { throw new ApiError(401, 'login'); };
  assert.equal((await openShop('/go/gmarket')).result, 'login_required');
  reply = async () => ({ url: 'javascript:alert(1)' });
  assert.equal((await openShop('/go/gmarket')).result, 'failed');
  assert.equal(opened.length, 1);
});
