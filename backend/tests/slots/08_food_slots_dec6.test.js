// Food windows of 6 Dec 2026 (scripts/food_slots_dec6_v1.js): a food timetable saved earlier in the admin is
// replaced once by 12–2 PM / 4–5:30 PM / 8–8:30 PM (order 1 hour ahead); groceries and bakery keep the saved windows;
// a later admin edit stays.
process.env.DELIVERY_GROUPS = 'on';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const T = require('./helpers');

const { H } = T;
before(async () => { await T.setup(); });
after(T.teardown);

test('saved food windows become the three new ones once; groceries keep theirs; later edits stay', async () => {
  const GC = H.ctx.M('GlobalConfig');
  const { CONFIG_KEY } = H.r('utils/deliveryGroups');
  await GC.destroy({ where: { key: [CONFIG_KEY, 'FOOD_SLOTS_DEC6_V1_DONE'] } });
  await GC.create({ key: CONFIG_KEY, value: {
    food: { slots: [{ start: '19:00', end: '19:15', cutoff: '18:30' }] },
    grocery: { slots: [{ start: '11:00', end: '13:00', cutoff: '06:00' }] },
  } });
  const { runFoodSlotsDec6Once } = H.r('scripts/food_slots_dec6_v1');
  const r = await runFoodSlotsDec6Once();
  assert.equal(r.changed, true);
  let v = (await GC.findOne({ where: { key: CONFIG_KEY } })).value;
  if (typeof v === 'string') v = JSON.parse(v);
  assert.deepEqual(v.food.slots.map((s) => `${s.cutoff}>${s.start}-${s.end}`), ['11:00>12:00-14:00', '15:00>16:00-17:30', '19:00>20:00-20:30']);
  assert.deepEqual(v.grocery.slots, [{ start: '11:00', end: '13:00', cutoff: '06:00' }]);
  // once: a later admin edit is not overwritten
  await GC.update({ value: { ...v, food: { slots: [{ start: '13:00', end: '14:00', cutoff: '12:00' }] } } }, { where: { key: CONFIG_KEY } });
  assert.deepEqual(await runFoodSlotsDec6Once(), { skipped: 'already done' });
  let w = (await GC.findOne({ where: { key: CONFIG_KEY } })).value;
  if (typeof w === 'string') w = JSON.parse(w);
  assert.equal(w.food.slots[0].start, '13:00');
});
