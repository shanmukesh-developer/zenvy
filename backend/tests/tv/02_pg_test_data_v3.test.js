// Owner-only test PG stays near SRM AP, version 3 (owner, 6 Dec 2026): scripts/test_data_v3_pgs.js +
// data/test_data_v3_pgs_2026-12-06.json. The PGs are added once, all isTestData, even after an earlier removal of the
// v2 test data; only the tester phones (Admin > Config > Test data) see them on the PG home, list and page; the Admin
// removal deletes them with their rooms and bookings and they never come back (until "Add again").
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const os = require('os');
const fs = require('fs');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
if (process.env.DELIVERY_SLOTS === undefined) process.env.DELIVERY_SLOTS = 'off';
process.env.JWT_SECRET = 'tv3-owner-test-pgs-secret-not-for-prod';
delete process.env.DATABASE_URL;
delete process.env.REDIS_URL;
delete process.env.REDIS_ENABLED;
delete process.env.TEST_VIEWER_PHONES;
delete process.env.DISABLE_TEST_DATA_V2;
delete process.env.REMOVE_TEST_DATA_V2;
delete process.env.DISABLE_TEST_DATA_V3;

const B = path.join(__dirname, '..', '..');
const r = (rel) => require(path.join(B, rel));
const { Sequelize } = require(path.join(B, 'node_modules/sequelize'));
const express = require(path.join(B, 'node_modules/express'));
const jwt = require(path.join(B, 'node_modules/jsonwebtoken'));

const TESTER_PHONE = '9000000201';
let ctx;
const tokenFor = (id, role) => jwt.sign({ id, role, tv: 0 }, process.env.JWT_SECRET);
const v3 = () => r('scripts/test_data_v3_pgs');
const v2 = () => r('scripts/test_data_v2_seed');
const data = () => r('data/test_data_v3_pgs_2026-12-06.json');
const names = () => data().pgs.map((p) => p.name);

test.before(async () => {
  const file = path.join(os.tmpdir(), `tv3-${process.pid}-${crypto.randomBytes(4).toString('hex')}.sqlite`);
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: file, logging: false });
  for (const [m, fn] of [
    ['models/User', 'initUserModel'], ['models/GlobalConfig', 'initGlobalConfigModel'], ['models/Notification', 'initNotificationModel'],
    ['models/Restaurant', 'initRestaurantModel'], ['models/MenuItem', 'initMenuItemModel'], ['models/DeliveryPartner', 'initDeliveryPartnerModel'],
    ['models/Order', 'initOrderModel'], ['models/VaultItem', 'initVaultItemModel'], ['models/Coupon', 'initCouponModel'],
    ['models/PGHostel', 'initPGHostelModel'], ['models/PGRoom', 'initPGRoomModel'], ['models/PGBooking', 'initPGBookingModel'],
    ['models/PGReview', 'initPGReviewModel'], ['models/PgPromotion', 'initPgPromotionModel'], ['models/BikePool', 'initBikePoolModel'],
    ['models/PoolRequest', 'initPoolRequestModel'],
  ]) r(m)[fn](sequelize);
  const M = sequelize.models;
  M.Order.belongsTo(M.Restaurant, { foreignKey: 'restaurantId', as: 'restaurant' });
  M.Restaurant.hasMany(M.MenuItem, { foreignKey: 'restaurantId', as: 'menuItems' });
  M.MenuItem.belongsTo(M.Restaurant, { foreignKey: 'restaurantId', as: 'restaurant' });
  M.PGRoom.belongsTo(M.PGHostel, { foreignKey: 'hostelId', as: 'hostel' });
  M.PGHostel.hasMany(M.PGRoom, { foreignKey: 'hostelId', as: 'rooms' });
  M.BikePool.belongsTo(M.User, { foreignKey: 'creatorId', as: 'creator' });
  M.BikePool.hasMany(M.PoolRequest, { foreignKey: 'poolId', as: 'requests' });
  r('utils/testView').hideTestRows(M.Restaurant, M.MenuItem, M.Order, M.VaultItem, M.PGHostel, M.PGRoom, M.BikePool);
  await sequelize.sync();
  r('config/db.js').getSequelize = () => sequelize;

  const app = express();
  app.use(express.json());
  app.use('/api', r('utils/testView').middleware());
  app.use('/api/pg', r('routes/pgRoutes'));
  const server = await require('../listenFree').listenFree(app);

  const mkUser = (name, phone, role = 'student') => M.User.create({ name, phone, role, isActive: true, isVerified: true, password: `x-tv3-${phone}` });
  const tester = await mkUser('TV3 Tester', TESTER_PHONE);
  const customer = await mkUser('TV3 Student', '9000000202');
  const admin = await mkUser('TV3 Admin', '9000000204', 'admin');
  // A real PG (not test data): everyone sees it, and the removal leaves it alone.
  const real = await M.PGHostel.create({ ownerId: admin.id, name: 'TV3 Real Residency', address: 'Neerukonda', distanceFromCollege: 1, baseRent: 7000, genderType: 'Boys', isActive: true });
  await M.PGRoom.create({ hostelId: real.id, roomNumber: '1', sharingType: 2, pricePerBed: 7000, totalBeds: 2, availableBeds: 1 });
  ctx = {
    sequelize, M, server, file, base: `http://127.0.0.1:${server.address().port}`,
    tester: tokenFor(tester.id, 'student'), testerId: tester.id, customer: tokenFor(customer.id, 'student'), admin: tokenFor(admin.id, 'admin'), adminId: admin.id, real,
  };
});

test.after(async () => {
  if (!ctx) return;
  await new Promise((res) => ctx.server.close(() => res()));
  await ctx.sequelize.close();
  for (const f of [ctx.file, `${ctx.file}-journal`]) { try { fs.unlinkSync(f); } catch { /* gone */ } }
});

const get = async (url, token) => {
  const res = await fetch(ctx.base + url, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body, text };
};
const testPgCount = () => ctx.M.PGHostel.count({ where: { isTestData: true } });

test('the data file: eight PGs around SRM AP, a real mix, free photos used once with credits', () => {
  const d = data();
  assert.strictEqual(d.pgs.length, 8);
  assert.deepStrictEqual([...new Set(d.pgs.map((p) => p.area))].sort(), ['Kuragallu', 'Mandadam', 'Neerukonda', 'Nidamarru', 'Tadepalli', 'Undavalli']);
  assert.deepStrictEqual([...new Set(d.pgs.map((p) => p.genderType))].sort(), ['Boys', 'Co-ed', 'Girls']);
  const rooms = d.pgs.flatMap((p) => p.rooms);
  assert.deepStrictEqual([...new Set(rooms.map((x) => x.sharingType))].sort(), [1, 2, 3, 4]);
  assert.ok(rooms.some((x) => x.hasAC) && rooms.some((x) => !x.hasAC));
  assert.ok(rooms.every((x) => x.pricePerBed >= 5000 && x.pricePerBed <= 14000), 'rents stay within 5,000-14,000');
  for (const p of d.pgs) {
    assert.strictEqual(p.baseRent, Math.min(...p.rooms.map((x) => x.pricePerBed)), p.name);
    assert.ok(p.lat > 16.4 && p.lat < 16.55 && p.lon > 80.45 && p.lon < 80.65, `${p.name}: pin near SRM AP`);
    assert.ok(p.securityDeposit > 0 && p.distanceFromCollege > 0, p.name);
    assert.ok(!JSON.stringify(p).match(/\b[6-9]\d{9}\b/), `${p.name}: no phone numbers`);
  }
  const photos = d.pgs.flatMap((p) => p.photos);
  const urls = photos.map((ph) => ph.url);
  assert.strictEqual(new Set(urls).size, urls.length, 'a photo is used twice');
  const v2Urls = r('data/test_data_v2_2026-11-03.json').pgs.flatMap((p) => p.photos.map((ph) => ph.url));
  assert.ok(urls.every((u) => !v2Urls.includes(u)), 'a v2 photo is reused');
  for (const ph of photos) {
    assert.match(ph.url, /^https:\/\/(thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//);
    assert.ok(!ph.url.includes('?'), 'no tracking query on the photo url');
    assert.match(ph.credit.license, /^(CC0|CC BY(-SA)? \d\.\d|Public domain)$/, ph.credit.title);
    assert.ok(ph.credit.author && ph.credit.title && ph.credit.source.startsWith('https://commons.wikimedia.org/wiki/File:'), ph.credit.title);
  }
});

test('nothing is added with no admin and no tester account yet; with an admin it is added once, even after a v2 removal', async () => {
  const { M } = ctx;
  // An earlier removal of the v2 test data must not block v3.
  await M.GlobalConfig.upsert({ key: v2().REMOVED, value: { at: new Date().toISOString(), by: 'earlier' } });
  await M.User.update({ role: 'student' }, { where: { id: ctx.adminId } });
  assert.deepStrictEqual(await v3().runTestDataV3Pgs({ reason: 'test' }), { skipped: 'no owner yet' });
  assert.strictEqual(await testPgCount(), 0);
  assert.strictEqual(await M.GlobalConfig.count({ where: { key: v3().DONE } }), 0);
  await M.User.update({ role: 'admin' }, { where: { id: ctx.adminId } });

  const first = await v3().runTestDataV3Pgs({ reason: 'test' });
  assert.strictEqual(first.pgs, 8, JSON.stringify(first));
  assert.strictEqual(first.rooms, data().pgs.reduce((n, p) => n + p.rooms.length, 0));
  assert.strictEqual(await testPgCount(), 8);
  assert.strictEqual(await M.PGRoom.count({ where: { isTestData: true } }), first.rooms);
  assert.strictEqual(await M.PGHostel.count({ where: { isTestData: false } }), 1, 'only the real PG is not test data');
  const rows = await M.PGHostel.findAll({ where: { isTestData: true } });
  for (const p of data().pgs) {
    const row = rows.find((x) => x.id === v3().idFor(p.key));
    assert.ok(row, p.name);
    assert.strictEqual(row.name, p.name);
    assert.strictEqual(row.ownerId, ctx.adminId);
    assert.ok(row.photos.length === 3 && row.photos[0].isCover && row.images.length === 3, p.name);
    assert.ok(row.messTimetable.meals.length >= 3 && Object.keys(row.messTimetable.days).length === 7, p.name);
    assert.ok(row.highlights.length && row.houseRules.length && row.policies && row.safety && row.locationGuide, p.name);
    assert.deepStrictEqual(row.contactInfo, { lat: p.lat, lng: p.lon });
  }
  // v3 ids never meet v2 ids
  assert.notStrictEqual(v3().idFor('pg:x'), v2().idFor('pg:x'));

  // a second run adds nothing, and a PG an admin deleted is not added back
  assert.deepStrictEqual(await v3().runTestDataV3Pgs({ reason: 'test' }), { skipped: 'done' });
  const gone = v3().idFor(data().pgs[7].key);
  await M.PGRoom.destroy({ where: { hostelId: gone } });
  await M.PGHostel.destroy({ where: { id: gone } });
  assert.deepStrictEqual(await v3().runTestDataV3Pgs({ reason: 'test' }), { skipped: 'done' });
  assert.strictEqual(await testPgCount(), 7);
  // put it back for the rest of the suite (as "Add again" would)
  await v3().clearV3Markers(M.GlobalConfig);
  assert.strictEqual((await v3().runTestDataV3Pgs({ reason: 'test' })).pgs, 1);
  assert.strictEqual(await testPgCount(), 8);
});

test('hidden from signed-out callers and other customers; the tester (phone saved in Admin > Config) sees them', async () => {
  const someName = names()[0];
  const id = v3().idFor(data().pgs[0].key);
  // before any tester phone is saved, nobody sees them
  for (const token of [null, ctx.customer, ctx.tester]) {
    const home = await get('/api/pg/home', token);
    assert.strictEqual(home.status, 200);
    assert.ok(home.text.includes('TV3 Real Residency'));
    assert.ok(!names().some((n) => home.text.includes(n)), 'test PG leaked');
  }
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; }, set() { return this; } };
  await r('controllers/adminController').updateGlobalConfig({ body: { key: 'TEST_VIEWER_PHONES', value: TESTER_PHONE }, user: { id: 'admin' } }, res);
  assert.strictEqual(res.statusCode, 200, JSON.stringify(res.body));
  assert.deepStrictEqual(res.body.matched, { customers: 1, riders: 0 });

  for (const token of [null, ctx.customer]) {
    const home = await get('/api/pg/home', token);
    assert.ok(!names().some((n) => home.text.includes(n)), 'test PG on a non-tester home');
    const list = await get('/api/pg', token);
    assert.strictEqual(list.status, 200);
    assert.ok(list.text.includes('TV3 Real Residency') && !list.text.includes(someName), 'test PG in a non-tester list');
    assert.strictEqual((await get(`/api/pg/${id}`, token)).status, 404);
  }
  const homeT = await get('/api/pg/home', ctx.tester);
  assert.ok(names().every((n) => homeT.text.includes(n)) && homeT.text.includes('TV3 Real Residency'), homeT.text.slice(0, 300));
  const listT = await get('/api/pg', ctx.tester);
  assert.ok(listT.text.includes(someName));
  const page = await get(`/api/pg/${id}`, ctx.tester);
  assert.strictEqual(page.status, 200);
  const pg = page.body.data || page.body.pg || page.body;
  assert.strictEqual(pg.name, someName);
  assert.ok(['rooms', 'mess', 'rules', 'policies', 'safety', 'location'].every((s) => pg.sections.includes(s)), JSON.stringify(pg.sections));
  assert.deepStrictEqual(pg.location, { lat: data().pgs[0].lat, lng: data().pgs[0].lon });
  // the tester's answer is not cached for others
  const after = await get('/api/pg/home');
  assert.ok(!names().some((n) => after.text.includes(n)), 'PG cache carried a test PG');
});

test('Admin > Config > Test data removal deletes them with rooms and bookings; they do not come back until Add again', async () => {
  const { M } = ctx;
  const hostelId = v3().idFor(data().pgs[1].key);
  const room = await M.PGRoom.findOne({ where: { hostelId } });
  await M.PGBooking.create({ userId: ctx.testerId, hostelId, roomId: room.id, checkInDate: new Date() });

  const out = await v2().removeTestDataV2({ by: 'test' });
  assert.deepStrictEqual(out.errors, []);
  assert.strictEqual(await testPgCount(), 0);
  assert.strictEqual(await M.PGRoom.count({ where: { isTestData: true } }), 0);
  assert.strictEqual(await M.PGBooking.count({ where: { hostelId } }), 0);
  assert.strictEqual(await M.PGHostel.count({ where: { name: 'TV3 Real Residency' } }), 1, 'the real PG stays');
  assert.strictEqual(await M.PGRoom.count({ where: { hostelId: ctx.real.id } }), 1);
  assert.ok(await M.GlobalConfig.findOne({ where: { key: v3().REMOVED } }));

  // boot, tester phones saved again: nothing comes back
  assert.deepStrictEqual(await v3().runTestDataV3Pgs({ reason: 'test' }), { skipped: 'removed' });
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; }, set() { return this; } };
  await r('controllers/adminController').updateGlobalConfig({ body: { key: 'TEST_VIEWER_PHONES', value: TESTER_PHONE }, user: { id: 'admin' } }, res);
  await new Promise((done) => setTimeout(done, 300));
  assert.strictEqual(await testPgCount(), 0);
  const homeT = await get('/api/pg/home', ctx.tester);
  assert.ok(!names().some((n) => homeT.text.includes(n)));

  // Add again brings them back
  const back = await v2().allowTestDataV2Again();
  assert.strictEqual(back.pgsV3.pgs, 8);
  assert.ok(await testPgCount() >= 8);
});

test('DISABLE_TEST_DATA_V3 skips the seed', async () => {
  process.env.DISABLE_TEST_DATA_V3 = 'true';
  try {
    await v3().clearV3Markers(ctx.M.GlobalConfig);
    assert.deepStrictEqual(await v3().runTestDataV3Pgs(), { skipped: 'disabled' });
  } finally {
    delete process.env.DISABLE_TEST_DATA_V3;
  }
});
