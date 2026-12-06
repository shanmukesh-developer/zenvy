// C8: FSSAI licence line shown on store pages, checkout and the order screen (FSSAI e-commerce
// display rule). Same wording as the backend's fssaiDisplayText (utils/storeCompliance.js) and the
// printed receipt. Never invent a number: only what the server sent is shown.
import React from 'react';
import { StyleProp, Text, TextStyle } from 'react-native';
import { useTheme } from '../context/ThemeContext';

/** Customer-facing text for a store's FSSAI licence number (string from the API, or null). */
export const fssaiDisplayText = (number?: string | null): string => {
  const n = typeof number === 'string' ? number.trim() : '';
  return n ? `FSSAI Lic. No. ${n}` : 'FSSAI licence not provided';
};

/**
 * Store pages (restaurant / stall / category / shop lists) show the licence line only while this is true.
 * owner 6 Dec 2026: hidden for now. Set back to true to show it again (checkout and the order screen are unaffected).
 */
export const SHOW_FSSAI = false;

type Props = {
  /** `fssaiLicenseNumber` from the API. `undefined` = not loaded yet (renders nothing). */
  number: string | null | undefined;
  /** Prefix with the store name (screens that list items from more than one store). */
  storeName?: string;
  color?: string;
  style?: StyleProp<TextStyle>;
  /** A store page: follows SHOW_FSSAI above. */
  storePage?: boolean;
};

export default function FssaiLine({ number, storeName, color, style, storePage }: Props) {
  const { colors } = useTheme();
  if (number === undefined) return null;
  if (storePage && !SHOW_FSSAI) return null;
  // Customers never see "licence not provided" (phone test 6 Dec 2026): no number, no line.
  if (!(typeof number === 'string' && number.trim())) return null;
  const text = storeName ? `${storeName} · ${fssaiDisplayText(number)}` : fssaiDisplayText(number);
  return (
    <Text
      style={[{ fontSize: 12, fontWeight: '600', color: color || colors.textMuted, marginTop: 6 }, style]}
      accessibilityLabel={text}
    >
      {text}
    </Text>
  );
}
