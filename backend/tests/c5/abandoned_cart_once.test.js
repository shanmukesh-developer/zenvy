// "Missing your ZenWe meals?" (routes/featureRoutes runAbandonedCartNudge, daily 10:00 IST). Phone check 6 Dec 2026:
// the same customer got it every day for a week and the title's 🍽️ showed as a broken box. Now: once per quiet spell
// (not again until the customer orders and goes quiet again), plain-text title, nobody who ordered in the last 3 days.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const H = require('./helpers');

const DAY = 24 * 60 * 60 * 1000;
let sent = [];
test.before(async () => {
  await H.setup();
  const push = require(path.join(H.B, 'utils/push'));
  const { recordNotifications } = require(path.join(H.B, 'utils/notificationStore'));
  // Same as the real one minus FCM: saves the in-app notification (the once-only check reads it).
  push.sendPushToTokens = async (tokens, title, body, data = {}, opts = {}) => {
    sent.push({ tokens: [...(tokens || [])], title, body, data });
    await recordNotifications({ userIds: opts.recipients, tokens, title, body, data });
    return { successCount: (tokens || []).length };
  };
});
test.after(async () => { await H.teardown(); });

const nudge = () => require(path.join(H.B, 'routes/featureRoutes')).runAbandonedCartNudge();
// A real order (POST /api/orders), then moved back in time.
const orderAt = async (user, shop, daysAgo) => {
  const r = await H.api('POST', '/api/orders', user.token, H.orderBody(shop.item.id, 'COD'));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.id || r.body._id || (r.body.order && (r.body.order.id || r.body.order._id));
  const at = new Date(Date.now() - daysAgo * DAY);
  await H.ctx.sequelize.query('UPDATE "Orders" SET "createdAt" = ? WHERE id = ?', { replacements: [at, id] });
  return id;
};

test('quiet customer is nudged once, not every day', async () => {
  const store = await H.mkStore();
  const u = await H.mkUser({ wallet: 500, fcmTokens: ['tok-quiet-1'] });
  await orderAt(u, store, 5);
  sent = [];
  await nudge();
  const mine = () => sent.filter((p) => p.tokens.includes('tok-quiet-1'));
  assert.equal(mine().length, 1, 'first day: one nudge');
  assert.equal(mine()[0].title, 'Missing your ZenWe meals?');
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(mine()[0].title), 'no emoji in the title');
  await nudge();
  await nudge();
  assert.equal(mine().length, 1, 'next days: no repeat');
});

test('ordering again and going quiet again earns one new nudge', async () => {
  const store = await H.mkStore();
  const u = await H.mkUser({ wallet: 500, fcmTokens: ['tok-again-1'] });
  await orderAt(u, store, 9);
  sent = [];
  await nudge();
  assert.equal(sent.filter((p) => p.tokens.includes('tok-again-1')).length, 1);
  // Make the first nudge older than the new order, then a new order 4 days ago.
  await H.ctx.sequelize.query('UPDATE "Notifications" SET "createdAt" = ? WHERE "userId" = ?', { replacements: [new Date(Date.now() - 6 * DAY), u.id] });
  await orderAt(u, store, 4);
  await nudge();
  assert.equal(sent.filter((p) => p.tokens.includes('tok-again-1')).length, 2);
});

test('someone who ordered in the last 3 days is not nudged', async () => {
  const store = await H.mkStore();
  const u = await H.mkUser({ wallet: 500, fcmTokens: ['tok-recent-1'] });
  await orderAt(u, store, 6);
  await orderAt(u, store, 1);
  sent = [];
  await nudge();
  assert.equal(sent.filter((p) => p.tokens.includes('tok-recent-1')).length, 0);
});
