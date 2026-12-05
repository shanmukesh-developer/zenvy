/**
 * Owner-only test data, version 3: PG stays near SRM AP (owner, 6 Dec 2026: test PG listings around the campus to try
 * the PG stays section on his phone). Same mechanism as scripts/test_data_v2_seed.js: every row has isTestData = true,
 * so only the tester phones in TEST_VIEWER_PHONES (Admin > Config > Test data) see it (utils/testView); everyone else,
 * the Play reviewer included, never does.
 *
 * Data: data/test_data_v3_pgs_2026-12-06.json: eight PGs in Neerukonda, Kuragallu, Mandadam, Nidamarru, Undavalli and
 * Tadepalli (Boys / Girls / Co-ed, AC and non-AC, 1-4 sharing), each with rooms, an Andhra mess timetable, highlights,
 * house rules, policies, safety, a location guide and an approximate map pin. Made-up names, no phone numbers. Photos
 * are Wikimedia Commons (free licences, credit per photo in the file), each used once.
 * Create-only and idempotent: ids are fixed from each row's key (own v3 namespace) and inserts skip rows that exist.
 * Runs once (TEST_DATA_V3_PGS_DONE), so a PG an admin deleted or edited is never added back or overwritten. It has its
 * own markers, so an earlier removal of the v2 test data (TEST_DATA_V2_REMOVED) does not block it.
 * Removal: Admin > Config > Test data (removeTestDataV2) deletes every test PG, these included, and sets
 * TEST_DATA_V3_REMOVED so they do not come back; "Add again" clears both markers. DISABLE_TEST_DATA_V3=true skips it.
 */
const crypto = require('crypto');
const { Op } = require('sequelize');

const DATA = '../data/test_data_v3_pgs_2026-12-06.json';
const DONE = 'TEST_DATA_V3_PGS_DONE';
const REMOVED = 'TEST_DATA_V3_REMOVED';

/** A fixed UUID (v5 layout) for a row key; its own namespace so it never meets a v2 id. */
const idFor = (key) => {
  const h = crypto.createHash('sha1').update(`zcs-test-data-v3:${key}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
};

const modelsOf = () => {
  const { getSequelize } = require('../config/db');
  const sequelize = getSequelize();
  return (name) => (sequelize && sequelize.models && sequelize.models[name]) || null;
};
const fieldsOf = (Model, row) => Object.fromEntries(Object.entries(row).filter(([k, v]) => v !== undefined && Model.rawAttributes[k]));
const isTrue = (v) => String(v || '').toLowerCase() === 'true';

/** Hostel and room rows for the data file, every section through the same validators the admin screens use. */
const buildRows = async (PGHostel, PGRoom, data, ownerId) => {
  const pg = require('../utils/pgContent');
  const hostels = [];
  const rooms = [];
  for (const p of data.pgs) {
    const photos = await pg.validatePhotos(p.photos.map(({ credit, ...photo }) => photo));
    hostels.push(fieldsOf(PGHostel, {
      id: idFor(p.key), isTestData: true, ownerId, name: p.name, address: p.address, area: p.area,
      distanceFromCollege: p.distanceFromCollege, genderType: p.genderType, baseRent: p.baseRent,
      securityDeposit: p.securityDeposit, totalRooms: p.totalRooms, amenities: p.amenities, description: p.description,
      photos, images: pg.imagesFromPhotos(photos), messTimetable: pg.validateMessTimetable(p.mess),
      highlights: pg.validateHighlights(p.highlights), houseRules: pg.validateHouseRules(p.houseRules),
      policies: pg.validatePolicies(p.policies), safety: pg.validateSafety(p.safety),
      locationGuide: pg.validateLocationGuide(p.locationGuide),
      // Map pin only (the public read never shows contact numbers; none are stored).
      contactInfo: { lat: p.lat, lng: p.lon },
      isActive: true, isVerified: false,
    }));
    for (const room of p.rooms) {
      rooms.push(fieldsOf(PGRoom, { id: idFor(`${p.key}/${room.roomNumber}`), isTestData: true, hostelId: idFor(p.key), ...room, securityDeposit: p.securityDeposit, isActive: true }));
    }
  }
  return { hostels, rooms };
};

let running = null;
/** Adds the v3 test PGs once (boot, after Admin > Config saves the tester phones, and on "Add again"). */
const runTestDataV3Pgs = ({ reason = 'boot' } = {}) => {
  if (!running) running = seed(reason).finally(() => { running = null; });
  return running;
};

const seed = async (reason) => {
  if (isTrue(process.env.DISABLE_TEST_DATA_V3)) return { skipped: 'disabled' };
  const M = modelsOf();
  const GlobalConfig = M('GlobalConfig');
  const PGHostel = M('PGHostel');
  const PGRoom = M('PGRoom');
  const User = M('User');
  if (!GlobalConfig || !PGHostel || !PGRoom || !User || !PGHostel.rawAttributes.isTestData || !PGRoom.rawAttributes.isTestData) return { skipped: 'models not ready' };
  if (await GlobalConfig.findOne({ where: { key: REMOVED } })) return { skipped: 'removed' };
  if (await GlobalConfig.findOne({ where: { key: DONE } })) return { skipped: 'done' };

  // Owned like an admin-made PG (pgRoutes: the admin who adds it) by the first admin, else by a tester; with neither
  // yet, nothing is marked and the next run (tester phones saved, next start) adds them.
  const admin = await User.findOne({ where: { role: 'admin' }, order: [['createdAt', 'ASC']], attributes: ['id'] });
  let ownerId = admin && admin.id;
  if (!ownerId) {
    const tv = require('../utils/testView');
    await tv.loadTesters({ fresh: true });
    [ownerId] = tv.testerUserIds();
  }
  if (!ownerId) return { skipped: 'no owner yet' };

  const data = require(DATA);
  const { hostels, rooms } = await buildRows(PGHostel, PGRoom, data, ownerId);
  const before = await PGHostel.count({ where: { id: { [Op.in]: hostels.map((h) => h.id) } }, hooks: false });
  await PGHostel.bulkCreate(hostels, { ignoreDuplicates: true });
  await PGRoom.bulkCreate(rooms, { ignoreDuplicates: true });
  const added = (await PGHostel.count({ where: { id: { [Op.in]: hostels.map((h) => h.id) } }, hooks: false })) - before;
  await GlobalConfig.upsert({ key: DONE, value: { at: new Date().toISOString(), pgs: hostels.length, rooms: rooms.length, reason }, description: 'Owner-only test PGs near SRM AP added (scripts/test_data_v3_pgs.js)' });
  try { require('../utils/responseCache').invalidateAll(); } catch { /* caches expire on their own */ }
  console.log(`🧪 [TEST_DATA_V3] Added ${added} test PGs with ${rooms.length} rooms (owner-only, ${reason}).`);
  return { reason, pgs: added, rooms: rooms.length };
};

/** Called by the Admin > Config > Test data removal (which deletes every test PG): keeps the v3 PGs from coming back. */
const markV3Removed = async (GlobalConfig, by) => {
  await GlobalConfig.upsert({ key: REMOVED, value: { at: new Date().toISOString(), by }, description: 'Owner-only test PGs (v3) removed; the seed will not add them again' });
};

/** "Add again": lets the v3 PGs be added once more. */
const clearV3Markers = async (GlobalConfig) => GlobalConfig.destroy({ where: { key: { [Op.in]: [REMOVED, DONE] } } });

module.exports = { runTestDataV3Pgs, markV3Removed, clearV3Markers, idFor, DONE, REMOVED };
