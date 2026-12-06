/**
 * Veg / egg / non-veg of a menu item: the admin's food type (dietType) first, else the veg flag.
 *
 * Egg dishes come from the API as dietType 'egg' with isVegetarian false, so screens that read only the veg flag
 * showed them with the red non-veg mark (phone test 6 Dec 2026). Every food mark uses this.
 */
export type DietKind = 'veg' | 'egg' | 'nonveg';

export const isVegFlag = (item: any): boolean =>
  item?.isVegetarian === true || String(item?.isVegetarian).toLowerCase() === 'true' || Number(item?.isVegetarian) === 1 || item?.isVeg === true;

export const dietKindOf = (item: any): DietKind => {
  const d = String(item?.dietType || '').toLowerCase().replace(/[^a-z]/g, '');
  if (d === 'egg' || d === 'eggetarian') return 'egg';
  if (d === 'veg' || d === 'vegetarian') return 'veg';
  if (d === 'nonveg' || d === 'nonvegetarian') return 'nonveg';
  return isVegFlag(item) ? 'veg' : 'nonveg';
};

/** Mark colours: green dot (veg), amber dot (egg, as the Egg filter chip), red triangle (non-veg). */
export const DIET_MARK = {
  veg: { color: '#22C55E', label: 'Veg' },
  egg: { color: '#D97706', label: 'Egg' },
  nonveg: { color: '#AF3F3F', label: 'Non-veg' },
} as const;
