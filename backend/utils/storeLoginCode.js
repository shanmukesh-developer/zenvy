// Stall sign-in IDs for the ZenWe Vendor app (owner, 5 Dec 2026): "store name and some number, rememberable".
// The code is the store name in lowercase letters only (whole words, up to 20 letters), plus the smallest number
// that makes it unique: "Biryani Nation" -> "biryanination1", "MNP Aunty Shop (since 2010)" -> "mnpauntyshop1".
// Only Local stalls get one (they may have no login phone). Sign-in ignores case, spaces and dashes
// (normalizeLoginCode). The code never changes once set, so a stall never has to learn a new one.
const { isLocalVendorStore } = require('./vendorTypes');

const normalizeLoginCode = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const MAX_BASE = 20;
const baseOf = (name) => {
  // Drop a bracketed note ("(since 2010)") and digits so the number at the end is ours alone. Whole words only, up to
  // 20 letters ("Charitha Food Centre" -> "charithafoodcentre", never "charithafoodcent").
  const words = String(name || '').replace(/\([^)]*\)/g, ' ').replace(/[0-9]+/g, ' ').split(/\s+/).map(normalizeLoginCode).filter(Boolean);
  let b = '';
  for (const w of words) { if (b && (b + w).length > MAX_BASE) break; b += w; }
  return (b || 'stall').slice(0, MAX_BASE);
};

/** Smallest free code for this name. `taken`: Set of codes already used. */
const makeLoginCode = (name, taken) => {
  const base = baseOf(name);
  for (let n = 1; ; n++) if (!taken.has(`${base}${n}`)) return `${base}${n}`;
};

/** Gives the store a code when it is a Local stall without one. Returns the code (or null). */
const ensureLoginCode = async (store, { transaction } = {}) => {
  if (!store || !isLocalVendorStore(store)) return store ? store.loginCode || null : null;
  if (store.loginCode) return store.loginCode;
  const Restaurant = store.constructor;
  const { Op } = require('sequelize');
  const rows = await Restaurant.findAll({ attributes: ['loginCode'], where: { loginCode: { [Op.ne]: null } }, transaction });
  const code = makeLoginCode(store.name, new Set(rows.map((r) => r.loginCode)));
  await Restaurant.update({ loginCode: code }, { where: { id: store.id }, transaction, hooks: false });
  store.loginCode = code;
  if (typeof store.setDataValue === 'function') store.setDataValue('loginCode', code);
  return code;
};

/** Boot: every Local stall without a code gets one (idempotent, cheap). */
const fillMissingLoginCodes = async () => {
  const Restaurant = require('../models/Restaurant').getRestaurantModel();
  // Once (STALL_LOGIN_CODES_V2_DONE): the first codes (5 Dec 2026, an hour old, never shared) were cut mid-word at 16
  // letters; clear them so every stall gets a whole-word code.
  const GlobalConfig = Restaurant.sequelize && Restaurant.sequelize.models && Restaurant.sequelize.models.GlobalConfig;
  if (GlobalConfig && !(await GlobalConfig.findOne({ where: { key: 'STALL_LOGIN_CODES_V2_DONE' } }))) {
    await Restaurant.update({ loginCode: null }, { where: {}, hooks: false });
    await GlobalConfig.create({ key: 'STALL_LOGIN_CODES_V2_DONE', value: { at: new Date().toISOString() }, description: 'Once: stall sign-in IDs re-made with whole words (utils/storeLoginCode)' });
  }
  const stores = await Restaurant.findAll({ attributes: ['id', 'name', 'vendorType', 'loginCode'], order: [['createdAt', 'ASC']] });
  const filled = [];
  for (const s of stores) if (isLocalVendorStore(s) && !s.loginCode) filled.push(`${s.name} -> ${await ensureLoginCode(s)}`);
  return { filled };
};

module.exports = { normalizeLoginCode, makeLoginCode, ensureLoginCode, fillMissingLoginCodes, baseOf };
