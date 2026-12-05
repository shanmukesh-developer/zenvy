// Stall sign-in IDs (owner, 5 Dec 2026): every Local stall gets "storename1" (utils/storeLoginCode) and signs in to the
// ZenWe Vendor app with it in any case / spacing; restaurants get none; the code is never in public store reads.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const H = require('./helpers');

before(async () => { await H.setup(); });
after(H.teardown);

// The c5 app does not mount the partner routes: call the login controller with a small req / res.
const login = (body) => new Promise((resolve, reject) => {
  const res = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(b) { resolve({ status: this.statusCode, body: b }); return this; }, cookie() { return this; }, setHeader() {} };
  Promise.resolve(H.r('controllers/restaurantController').restaurantLogin({ body, headers: {}, ip: '127.0.0.1' }, res)).catch(reject);
});
const mk = (name, extra = {}) => H.ctx.M('Restaurant').create({ name, location: 'Neerukonda', password: 'stallpass1', isActive: false, vendorType: 'LOCAL_VENDOR', ...extra });

test('codes: name letters + smallest free number; brackets and digits in the name are dropped', () => {
  const { makeLoginCode, normalizeLoginCode } = H.r('utils/storeLoginCode');
  assert.equal(makeLoginCode('Biryani Nation', new Set()), 'biryanination1');
  assert.equal(makeLoginCode('Biryani Nation', new Set(['biryanination1'])), 'biryanination2');
  assert.equal(makeLoginCode('MNP Aunty Shop (since 2010)', new Set()), 'mnpauntyshop1');
  assert.equal(makeLoginCode('Babai Shop (One 8)', new Set()), 'babaishop1');
  assert.equal(makeLoginCode('!!!', new Set()), 'stall1');
  assert.equal(makeLoginCode('Charitha Food Centre', new Set()), 'charithafoodcentre1');
  assert.equal(makeLoginCode('Triangle Food Court', new Set()), 'trianglefoodcourt1');
  assert.equal(makeLoginCode('Supercalifragilistic Expialidocious', new Set()), 'supercalifragilistic1');
  assert.equal(normalizeLoginCode(' Biryani-Nation 1 '), 'biryanination1');
});

test('stalls get a code once, restaurants none; sign in with the code in any case', async () => {
  const { ensureLoginCode, fillMissingLoginCodes } = H.r('utils/storeLoginCode');
  const a = await mk('Code Test Kitchen');
  const b = await mk('Code Test Kitchen 2');
  const rest = await H.ctx.M('Restaurant').create({ name: 'Code Test Restaurant', location: 'SRM AP', password: 'restpass1' });
  await fillMissingLoginCodes();
  await a.reload(); await b.reload(); await rest.reload();
  assert.equal(a.loginCode, 'codetestkitchen1');
  assert.equal(b.loginCode, 'codetestkitchen2');
  assert.equal(rest.loginCode, null);
  assert.equal(await ensureLoginCode(a), 'codetestkitchen1'); // never changes

  const ok = await login({ id: 'CodeTest Kitchen1', password: 'stallpass1', app: 'vendor' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.restaurant.id, a.id);
  assert.equal((await login({ id: 'codetestkitchen2', password: 'wrong-pass', app: 'vendor' })).status, 401);
  // the exact store name still works
  assert.equal((await login({ id: 'code test kitchen 2', password: 'stallpass1', app: 'vendor' })).status, 200);
});

test('the code is private: not in public store fields', () => {
  assert.ok(H.r('utils/publicFields').STORE_PRIVATE_FIELDS.includes('loginCode'));
});
