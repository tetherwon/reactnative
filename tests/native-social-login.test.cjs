const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('typescript');

function load(mocks) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', 'src/lib/nativeSocialLogin.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(js, {
    exports, Error, Promise, String, Boolean,
    require: (p) => { if (!(p in mocks)) throw Error('missing ' + p); return mocks[p]; },
  });
  return exports;
}

const STATUS = { SIGN_IN_CANCELLED: '12501', IN_PROGRESS: 'ip', PLAY_SERVICES_NOT_AVAILABLE: 'ps' };

function googleMock(signIn) {
  const calls = [];
  return {
    calls,
    mod: {
      statusCodes: STATUS,
      isErrorWithCode: (e) => !!e && typeof e === 'object' && 'code' in e,
      GoogleSignin: {
        configure: (o) => calls.push(['configure', o]),
        hasPlayServices: async () => true,
        signIn: async () => signIn(),
        signOut: async () => calls.push(['signOut']),
      },
    },
  };
}

function mocks({ os = 'android', extra = { googleWebClientId: 'web-id' }, google, apple } = {}) {
  const m = {
    'expo-constants': { __esModule: true, default: { expoConfig: { extra } } },
    'expo-crypto': { randomUUID: () => 'nonce-1' },
    'react-native': { Platform: { OS: os } },
    './nativePrompts': { withNativePrompt: (fn) => fn() },
  };
  if (google) m['@react-native-google-signin/google-signin'] = google;
  if (apple) m['expo-apple-authentication'] = apple;
  return m;
}

test('google native login returns the idToken and configures the web client id', async () => {
  const g = googleMock(() => ({ type: 'success', data: { idToken: 'id-tok' } }));
  const lib = load(mocks({ google: g.mod }));
  assert.equal(lib.googleNativeSupported(), true);
  assert.equal(await lib.signInWithGoogleNative(), 'id-tok');
  assert.equal(JSON.stringify(g.calls[0]), JSON.stringify(['configure', { webClientId: 'web-id' }]));
});

test('google cancel is silent, config errors fall back to the browser flow', async () => {
  let reply = () => ({ type: 'cancelled' });
  const g = googleMock(() => reply());
  const lib = load(mocks({ google: g.mod }));
  await assert.rejects(lib.signInWithGoogleNative(), /cancelled/);
  reply = () => { throw Object.assign(new Error('x'), { code: STATUS.SIGN_IN_CANCELLED }); };
  await assert.rejects(lib.signInWithGoogleNative(), /cancelled/);
  reply = () => { throw Object.assign(new Error('DEVELOPER_ERROR'), { code: '10' }); };
  await assert.rejects(lib.signInWithGoogleNative(), (e) => e instanceof lib.NativeLoginUnavailable);
  reply = () => ({ type: 'success', data: { idToken: null } });
  await assert.rejects(lib.signInWithGoogleNative(), (e) => e instanceof lib.NativeLoginUnavailable);
});

test('google native is off without a web client id, a module, or the iOS url scheme', () => {
  const g = googleMock(() => ({}));
  assert.equal(load(mocks({ google: g.mod, extra: {} })).googleNativeSupported(), false);
  assert.equal(load(mocks({})).googleNativeSupported(), false, 'module missing must not crash');
  assert.equal(load(mocks({ os: 'ios', google: g.mod })).googleNativeSupported(), false);
  assert.equal(load(mocks({ os: 'ios', google: g.mod, extra: { googleWebClientId: 'w', googleIosNative: true } }))
    .googleNativeSupported(), true);
});

test('apple native login sends identityToken, nonce and the one-time full name', async () => {
  let reply = async () => ({ identityToken: 'apple-tok', fullName: { familyName: '김', givenName: '쇼핑' } });
  const apple = {
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
    isAvailableAsync: async () => true,
    signInAsync: async (opts) => { assert.equal(opts.nonce, 'nonce-1'); return reply(); },
  };
  const lib = load(mocks({ os: 'ios', apple }));
  assert.deepEqual({ ...(await lib.signInWithAppleNative()) }, { identityToken: 'apple-tok', nonce: 'nonce-1', fullName: '김쇼핑' });
  reply = async () => { throw Object.assign(new Error('c'), { code: 'ERR_REQUEST_CANCELED' }); };
  await assert.rejects(lib.signInWithAppleNative(), /cancelled/);
  const android = load(mocks({ os: 'android', apple }));
  await assert.rejects(android.signInWithAppleNative(), (e) => e instanceof android.NativeLoginUnavailable);
});
