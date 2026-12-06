/**
 * Same design on every phone width (owner, 6 Dec 2026). The screens were designed at about 390 dp wide.
 * These helpers scale a design value with the screen width, gently (moderate scale), so a 320 dp phone and a
 * 430 dp phone show the same layout and proportions without text becoming tiny or controls becoming huge.
 *
 *   rs(16)            spacing / padding / gap / radius / icon size (factor 0.5 of the width change)
 *   rs(200, 1)        full proportional size (hero images, cards that must keep their share of the width)
 *   useResponsive()   the same, re-rendering on rotation / window resize; also `w`, `isNarrow`, `isTablet`.
 *
 * Text sizes need nothing: utils/appText.ts scales every Text from the same width (and keeps it readable).
 */
import { Dimensions, useWindowDimensions } from 'react-native';

export const DESIGN_WIDTH = 390;
const MIN = 0.86; // a 320 dp phone: controls stay usable (touch targets >= 44 dp stay >= ~40)
const MAX = 1.25; // tablets / desktop web: no giant phone layout

const shortSide = (w: number, h: number) => Math.min(w, h) || DESIGN_WIDTH;

export function scaleFor(width: number, value: number, factor = 0.5): number {
  const ratio = Math.min(MAX, Math.max(MIN, width / DESIGN_WIDTH));
  return Math.round((value + (value * ratio - value) * factor) * 2) / 2;
}

/** Scale a design value by the current window width (read once per call; prefer useResponsive in components). */
export function rs(value: number, factor = 0.5): number {
  const { width, height } = Dimensions.get('window');
  return scaleFor(shortSide(width, height), value, factor);
}

export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const w = shortSide(width, height);
  return {
    w,
    isNarrow: w < 360,
    isTablet: w >= 600,
    rs: (value: number, factor = 0.5) => scaleFor(w, value, factor),
  };
}
