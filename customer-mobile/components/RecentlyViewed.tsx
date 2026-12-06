import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions } from 'react-native';
// expo-image (memory + disk cache, downsampled CDN URLs) in place of react-native's Image
import { CachedImage as Image } from './SafeImage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useFocusEffect } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { dietNow } from '../utils/themeNow';

const { width: SW } = Dimensions.get('window');
const CARD_SIZE = 152;

const STORAGE_KEY = 'zenvy_recently_viewed';

export interface ViewedItem {
  id: string;
  name: string;
  restaurantName?: string;
  price?: number;
  image: string;
  type: 'product' | 'restaurant';
}

export async function saveRecentlyViewed(item: ViewedItem) {
  try {
    const existing = await AsyncStorage.getItem(STORAGE_KEY);
    let items: ViewedItem[] = existing ? JSON.parse(existing) : [];
    if (!Array.isArray(items)) items = [];

    // Remove if already exists and push to front
    items = items.filter(i => i.id !== item.id);
    items.unshift(item);

    // Keep only last 10
    items = items.slice(0, 10);

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch (e) {
    console.error('Error saving recently viewed:', e);
  }
}

/** accent: the Home Non-veg / Veg theme colour (owner redesign, 9 Nov 2026). */
export default function RecentlyViewed({ accent = dietNow().acc }: { accent?: string } = {}) {
  const router = useRouter();
  const { isDark, colors } = useTheme();
  const [items, setItems] = useState<ViewedItem[]>([]);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      const load = async () => {
        try {
          const existing = await AsyncStorage.getItem(STORAGE_KEY);
          if (!isMounted) return;
          const parsed = existing ? JSON.parse(existing) : [];
          setItems(Array.isArray(parsed) ? parsed.filter((i: any) => i && i.id && i.name) : []);
        } catch (e) {
          console.error(e);
        }
      };
      load();
      return () => { isMounted = false; };
    }, [])
  );

  if (items.length === 0) return null;

  const txt = isDark ? COLORS.textPrimary : COLORS.textDark;
  const txtSec = isDark ? COLORS.textSecondary : COLORS.textDarkSecondary;
  const cardBg = isDark ? colors.card : COLORS.bgLightCard;
  const border = isDark ? COLORS.borderDark : COLORS.borderLight;

  const handleClear = async () => {
    await AsyncStorage.removeItem(STORAGE_KEY);
    setItems([]);
  };

  return (
    <View style={s.container}>
      <View style={s.headerRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }}>
          <View style={[s.headBar, { backgroundColor: accent }]} />
          <Text style={[s.sectionTitle, { color: txt }]} numberOfLines={1}>Recently viewed</Text>
        </View>
        <TouchableOpacity onPress={handleClear} style={[s.clearBtn, { borderColor: accent }]} accessibilityRole="button" accessibilityLabel="Clear recently viewed">
          <Text style={[s.clearText, { color: accent }]}>Clear</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.scrollContent}
      >
        {items.map((item, idx) => (
          <TouchableOpacity
            key={item.id + idx}
            style={[s.card, { backgroundColor: cardBg, borderColor: border }]}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={`${item.type === 'product' ? 'Dish' : 'Store'}: ${item.name}. Open again`}
            onPress={() => {
              const { playSound } = require('../utils/sounds');
              playSound(item.type === 'restaurant' ? 'premiumRestaurantTransition' : 'click');
              if (item.type === 'product') {
                router.push(`/products/${item.id}` as any);
              } else {
                router.push(`/restaurant/${item.id}` as any);
              }
            }}
          >
            <View>
              <Image source={{ uri: item.image || '' }} style={s.cardImg} />
              {/* what it is, at a glance */}
              <View style={[s.kindTag, { backgroundColor: isDark ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.92)' }]}>
                <Text style={[s.kindTagTxt, { color: accent }]}>{item.type === 'product' ? 'Dish' : 'Store'}</Text>
              </View>
            </View>
            <View style={[s.cardContent, { backgroundColor: isDark ? '#17171C' : '#fff' }]}>
              <Text style={[s.cardName, { color: txt }]} numberOfLines={1}>{item.name}</Text>
              {!!(item.type === 'product' && item.restaurantName) && (
                <Text style={[s.cardSub, { color: txtSec }]} numberOfLines={1}>{item.restaurantName}</Text>
              )}
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    marginTop: 20,
    marginBottom: 4,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.red,
    marginBottom: 1,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  headBar: { width: 4, height: 20, borderRadius: 2, marginRight: 10 },
  clearBtn: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  clearText: {
    fontSize: 12,
    fontWeight: '800',
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 12,
  },
  card: {
    width: CARD_SIZE,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    ...SHADOWS.card,
  },
  cardImg: {
    width: '100%',
    height: 112,
    resizeMode: 'cover',
  },
  // Bottom-left (phone test 6 Dec 2026): at the top-left it covered the store name printed on cover photos.
  kindTag: { position: 'absolute', left: 8, bottom: 8, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  kindTagTxt: { fontSize: 10.5, fontWeight: '900', letterSpacing: 0.2 },
  cardOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  cardContent: {
    paddingHorizontal: 10,
    paddingTop: 7,
    paddingBottom: 9,
  },
  cardName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#fff',
  },
  cardSub: {
    fontSize: 10.5,
    marginTop: 1,
  },
});
