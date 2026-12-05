// Food delivery windows (owner, 6 Dec 2026): 12:00–2:00 PM, 4:00–5:30 PM and 8:00–8:30 PM, each booked at least
// 1 hour ahead (order by 11 AM, 3 PM, 7 PM), the same for SRM AP and Amrita. The defaults in utils/deliveryGroups
// already say so, but a food timetable the admin saved earlier (GlobalConfig DELIVERY_GROUPS) would still win, so
// this sets the saved food windows once (FOOD_SLOTS_DEC6_V1_DONE). Groceries and bakery keep what the admin saved.
// Later admin edits always stay. DISABLE_FOOD_SLOTS_DEC6=true skips it.
const MARKER = 'FOOD_SLOTS_DEC6_V1_DONE';

const runFoodSlotsDec6Once = async () => {
  if (String(process.env.DISABLE_FOOD_SLOTS_DEC6 || '').toLowerCase() === 'true') return { skipped: 'disabled' };
  const { getSequelize } = require('../config/db');
  const sequelize = getSequelize();
  const GlobalConfig = sequelize && sequelize.models && sequelize.models.GlobalConfig;
  if (!GlobalConfig) return { skipped: 'models not ready' };
  if (await GlobalConfig.findOne({ where: { key: MARKER } })) return { skipped: 'already done' };
  const G = require('../utils/deliveryGroups');
  const food = G.DEFAULT_GROUPS.food.slots.map(({ start, end, cutoff }) => ({ start, end, cutoff }));
  let changed = false;
  await sequelize.transaction(async (t) => {
    if (await GlobalConfig.findOne({ where: { key: MARKER }, transaction: t })) return;
    const row = await GlobalConfig.findOne({ where: { key: G.CONFIG_KEY }, transaction: t });
    if (row) {
      let value = row.value;
      if (typeof value === 'string') { try { value = JSON.parse(value); } catch { value = {}; } }
      const next = { ...(value && typeof value === 'object' ? value : {}), food: { ...((value && value.food) || {}), slots: food } };
      await row.update({ value: next }, { transaction: t });
      changed = true;
    }
    await GlobalConfig.create({ key: MARKER, value: { at: new Date().toISOString(), changed, food }, description: 'Once: food delivery windows 12-2, 4-5:30, 8-8:30 (scripts/food_slots_dec6_v1.js)' }, { transaction: t });
  });
  try { require('../utils/deliverySlots')._resetConfig && require('../utils/deliverySlots')._resetConfig(); } catch { /* cache expires in 30 s anyway */ }
  return { changed };
};

module.exports = { runFoodSlotsDec6Once, MARKER };
