import React, { useCallback } from 'react';
import { Animated, Platform, StatusBar, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';

/** Dark backdrop -> light clock and icons (6 Dec 2026: the clock was dark on the dark green / red headers). */
const isDarkColor = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 150;
};

/**
 * Opaque backdrop for the status-bar area on edge-to-edge screens whose header scrolls away.
 *
 * The app draws under a transparent, translucent status bar (app/_layout.tsx). Screens that keep their
 * header INSIDE the ScrollView (Food & groceries home, PG building / room photos, product photos) used to
 * scroll their content straight under the clock and the status icons. Put this as the LAST child of the
 * screen's root View (a sibling of the ScrollView): it covers exactly the status-bar height and fades in
 * once the content starts to move under it, so the screen at rest looks the same as before.
 *
 *   scrollY  the ScrollView's vertical offset (Animated.Value); without it the backdrop is always on
 *   from/to  scroll range (px) over which it fades from clear to opaque
 */
export default function StatusBarScrim({ color, scrollY, from = 0, to = 12 }: {
  color: string; scrollY?: Animated.Value; from?: number; to?: number;
}) {
  const insets = useSafeAreaInsets();
  // An always-on backdrop decides the clock colour while its screen is focused: light icons on a dark header.
  // Set again a moment later because the root layout's own status-bar effect runs after the screen's on start-up.
  useFocusEffect(useCallback(() => {
    if (scrollY) return undefined;
    const style = isDarkColor(color) ? 'light-content' : 'dark-content';
    StatusBar.setBarStyle(style, true);
    const t = setTimeout(() => StatusBar.setBarStyle(style, true), 120);
    return () => clearTimeout(t);
  }, [color, scrollY]));
  const height = Math.round(Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0));
  if (height <= 0) return null;
  const opacity = scrollY
    ? scrollY.interpolate({ inputRange: [from, Math.max(from + 1, to)], outputRange: [0, 1], extrapolate: 'clamp' })
    : 1;
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[st.scrim, { height, backgroundColor: color, opacity }]} />;
}

const st = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50, elevation: 50 },
});
