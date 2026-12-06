// Removing orders (test data / store clean-ups) deletes their cash rows AND takes the amounts back off the
// rider's cashHeldPaise, so the daily cash check stays clean (owner 6 Dec: "cash held ₹744 but history ₹549").
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const H = require('./helpers');

const { api } = H;
let admin;
before(async () => {
  await H.setup();
  admin = await H.mkUser({ role: 'admin' });
});
after(H.teardown);

test('removeOrderCashRows keeps balance == history', async () => {
  const d = await H.mkRider();
  const user = await H.mkUser();
  const a = await H.mkStore({ price: 100 });
  const b = await H.mkStore({ price: 60 });
  const r1 = await H.fullDelivery({ item: a.item, user, rider: d });
  assert.equal(r1.res.status, 200);
  const r2 = await H.fullDelivery({ item: b.item, user, rider: d });
  assert.equal(r2.res.status, 200);
  const rowsBefore = await H.cashRows(d.id);
  assert.equal(rowsBefore.length, 2);
  const heldBefore = Number((await H.ctx.M('DeliveryPartner').findByPk(d.id, { raw: true })).cashHeldPaise);

  // Remove the first store's order (what the test-data clean-up does), then the order itself.
  const gone = String(rowsBefore.find((r) => true).orderId);
  const goneRow = rowsBefore.find((r) => String(r.orderId) === gone);
  const sequelize = H.ctx.M('RiderCashEntry').sequelize;
  const n = await H.r('utils/riderCash').removeOrderCashRows(sequelize, [gone]);
  assert.equal(n, 1);
  await H.ctx.M('Order').destroy({ where: { id: gone } });

  const heldAfter = Number((await H.ctx.M('DeliveryPartner').findByPk(d.id, { raw: true })).cashHeldPaise);
  assert.equal(heldAfter, heldBefore - Number(goneRow.amountPaise));
  const check = await api('GET', '/api/admin/rider-cash/reconcile', admin.token);
  assert.equal(check.status, 200);
  assert.equal(check.body.counts.mismatches, 0, JSON.stringify(check.body));
  assert.equal(check.body.ok, true, JSON.stringify(check.body));
  // Nothing to remove: no change.
  assert.equal(await H.r('utils/riderCash').removeOrderCashRows(sequelize, []), 0);
});
