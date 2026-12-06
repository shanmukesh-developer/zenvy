// Food search (phone test 6 Dec 2026): "lollipop" matched more than 15 restaurant dishes and the unordered, capped
// read never reached the Local stalls' dishes. Stall dishes now always get their own share, the list says when it
// was cut (itemsCapped), and dishes whose name matches come first.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const H = require('../c5/helpers');

before(async () => {
  await H.setup();
  // The search reads each dish's store (as the app's models do; the shared test setup leaves it out).
  const M = (n) => H.ctx.M(n);
  if (!M('MenuItem').associations.restaurant) M('MenuItem').belongsTo(M('Restaurant'), { foreignKey: 'restaurantId', as: 'restaurant' });
});
after(() => H.teardown());

test('search finds Local stall dishes even when restaurant dishes fill the list', async () => {
  const word = `Zlolli${Date.now() % 100000}`;
  const kitchen = await H.ctx.M('Restaurant').create({ name: 'Search Kitchen', location: 'SRM AP', isActive: true, vendorType: 'RESTAURANT' });
  for (let i = 0; i < 40; i++) {
    await H.ctx.M('MenuItem').create({ restaurantId: kitchen.id, name: `Chicken ${word} ${i}`, price: 100, isAvailable: true });
  }
  const stall = await H.ctx.M('Restaurant').create({ name: 'Search Stall', location: 'Kuragallu', isActive: true, vendorType: 'LOCAL_VENDOR' });
  await H.ctx.M('MenuItem').create({ restaurantId: stall.id, name: `Stall ${word} Biryani`, price: 120, isAvailable: true });
  await H.ctx.M('MenuItem').create({ restaurantId: stall.id, name: 'Plain rice', description: `goes with ${word}`, price: 50, isAvailable: true });
  // A hidden stall's dish stays out.
  const draft = await H.ctx.M('Restaurant').create({ name: 'Draft Stall', location: 'Kuragallu', isActive: false, vendorType: 'LOCAL_VENDOR' });
  await H.ctx.M('MenuItem').create({ restaurantId: draft.id, name: `Draft ${word}`, price: 90, isAvailable: true });

  const r = await H.api('GET', `/api/users/search?q=${encodeURIComponent(word)}`);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  const names = r.body.items.map((i) => i.name);
  assert.ok(names.includes(`Stall ${word} Biryani`), 'the stall dish is found');
  assert.ok(!names.includes(`Draft ${word}`), 'a hidden stall is not searched');
  assert.equal(r.body.itemsCapped, true, 'more matched than were sent');
  assert.equal(names[names.length - 1], 'Plain rice', 'a description-only match comes after the name matches');
  assert.equal(new Set(r.body.items.map((i) => i.id)).size, names.length, 'no dish twice');
});

test('a short result list is not marked as cut', async () => {
  const word = `Zqraw${Date.now() % 100000}`;
  const kitchen = await H.ctx.M('Restaurant').create({ name: 'Search Kitchen 2', location: 'SRM AP', isActive: true, vendorType: 'RESTAURANT' });
  await H.ctx.M('MenuItem').create({ restaurantId: kitchen.id, name: `${word} Roll`, price: 80, isAvailable: true });
  const r = await H.api('GET', `/api/users/search?q=${encodeURIComponent(word)}`);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.items.map((i) => i.name), [`${word} Roll`]);
  assert.equal(r.body.itemsCapped, false);
});
