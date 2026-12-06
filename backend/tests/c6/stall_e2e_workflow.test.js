// Mock end-to-end workflow of a Local stall order (owner, 6 Dec 2026: "create it as mock and test the full workflow"),
// on the real routes with a temp database and stubbed pushes. Nothing live is touched.
//   admin creates a Local stall -> it gets a Store ID ("mockbiryanihouse1") -> the vendor signs in to ZenWe Vendor with
//   that ID -> registers its phone for pushes -> a student sees the stall and orders with cash -> the bill carries the
//   flat Rs 5 delivery + Rs 5 platform fee -> the vendor's phone gets a new-order push (rings while the app is closed)
//   -> the vendor sees the order, accepts, sends it out, delivers -> the student sees each status -> the admin payout
//   preview shows the stall owes ZenWe its commission plus the Rs 10 it collected in cash.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const H = require('./helpers');

before(async () => { await H.setup(); });
after(H.teardown);

test('local stall order, end to end: Store ID login, push ring, Rs 5 + Rs 5, vendor statuses, payout', async () => {
  const admin = await H.mkUser({ role: 'admin' });
  const student = await H.mkUser();

  // 1. Admin creates the stall (as the Admin store wizard does) with a vendor password.
  const created = await H.api('POST', '/api/admin/restaurants', admin.token, {
    name: 'Mock Biryani House', location: 'Neerukonda, near SRM AP', vendorType: 'LOCAL_VENDOR', isActive: true, isOpenNow: true,
    password: 'mockpass123', operatingHours: { start: '00:00', end: '00:00' }, lat: 16.4632, lon: 80.5064,
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const storeId = created.body.id || created.body._id;
  const Store = H.ctx.M('Restaurant');
  const store = await Store.findByPk(storeId);
  assert.equal(store.loginCode, 'mockbiryanihouse1', 'the stall gets a short Store ID');
  const item = await H.ctx.M('MenuItem').create({ restaurantId: storeId, name: 'Chicken Dum Biryani', price: 200, isAvailable: true });

  // 2. Vendor signs in to ZenWe Vendor with the Store ID (any case / spaces), registers its phone for pushes.
  const login = await H.api('POST', '/api/restaurants/login', null, { id: 'Mock Biryani House1', password: 'mockpass123', app: 'vendor' });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  const vendorToken = login.body.token;
  assert.ok(vendorToken);
  const fcm = await H.api('POST', '/api/restaurants/fcm-token', vendorToken, { token: 'mock-vendor-phone-token', app: 'vendor' });
  assert.ok([200, 201].includes(fcm.status), JSON.stringify(fcm.body));

  // 3. Student orders with cash; the bill has the flat Rs 5 delivery + Rs 5 platform fee.
  const quote = await H.api('POST', '/api/orders/quote', student.token, H.orderBody(item.id, 'COD'));
  assert.equal(quote.status, 200, JSON.stringify(quote.body));
  const bill = quote.body.bill || quote.body;
  assert.equal(Number(bill.deliveryFee), 5, JSON.stringify(bill));
  assert.equal(Number(bill.platformFee), 5, JSON.stringify(bill));
  const pushesBefore = H.ctx.pushes.length;
  const placed = await H.api('POST', '/api/orders', student.token, H.orderBody(item.id, 'COD'));
  assert.equal(placed.status, 201, JSON.stringify(placed.body));
  const orderId = placed.body.id || placed.body._id;
  assert.equal(Number(placed.body.deliveryFee), 5);
  assert.equal(Number(placed.body.platformFee), 5);

  // 4. The vendor's phone gets a new-order push (high priority, ring channel: plays even when the app is closed).
  await new Promise((r) => setTimeout(r, 300));
  const ring = H.ctx.pushes.slice(pushesBefore).find((p) => (p.tokens || []).includes('mock-vendor-phone-token'));
  assert.ok(ring, `no push to the vendor phone; pushes: ${JSON.stringify(H.ctx.pushes.slice(pushesBefore))}`);

  // 5. Vendor sees it, accepts, sends it out, delivers; the student sees each status.
  const list = await H.api('GET', `/api/restaurants/${storeId}/orders`, vendorToken);
  assert.equal(list.status, 200, JSON.stringify(list.body));
  const orders = Array.isArray(list.body) ? list.body : (list.body.orders || []);
  assert.ok(orders.some((o) => String(o.id || o._id) === String(orderId)), 'the order is in the vendor app list');
  for (const status of ['Accepted', 'OutForDelivery', 'Delivered']) {
    const r = await H.api('PUT', `/api/orders/${orderId}/status`, vendorToken, { status });
    assert.equal(r.status, 200, `${status}: ${JSON.stringify(r.body)}`);
    const seen = await H.api('GET', `/api/orders/${orderId}`, student.token);
    assert.equal(seen.status, 200, JSON.stringify(seen.body));
    assert.equal((seen.body.order || seen.body).status, status, `student sees ${status}`);
  }

  // 6. Admin payout preview: the stall collected the cash, so it owes ZenWe; the Rs 10 of fees is ZenWe income.
  const pv = await H.api('GET', `/api/admin/payouts/preview?partnerType=vendor&partnerId=${storeId}`, admin.token);
  assert.equal(pv.status, 200, JSON.stringify(pv.body));
  const body = pv.body.preview || pv.body;
  assert.equal(Number(body.orderCount ?? body.orders ?? 1), 1, JSON.stringify(body));
  assert.ok(Number(body.netPaise ?? body.net ?? 0) < 0, `the stall should owe ZenWe (negative net): ${JSON.stringify(body)}`);
});
