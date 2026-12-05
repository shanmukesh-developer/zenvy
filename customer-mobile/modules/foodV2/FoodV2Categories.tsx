/**
 * ZenWe Grocery, ZenWe's own store (owner, 26 Nov 2026): opened from the Groceries landing's hero, "Shop now", the
 * Groceries tile and "View all". Its admin-managed categories (Admin > Grocery store) as tiles, then every product
 * and the other aisles. Each opens its product list.
 * (Was: all categories, "Shop by category" > View all.) The seven main category tiles (balanced rows),
 * then every other aisle and shelf that has products, as a plain list. Each opens its listing.
 * Others → Food & groceries (modules/foodV2).
 */
import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { PressScale } from '../../modules/others/motion';
import { FOOD } from './foodV2Theme';
import { ESSENTIAL_AISLES, LIST_TITLES, SEARCH, chipLabel, shelfItems, tileRows } from './FoodV2Data';
import { useFoodV2Ui, Enter } from './FoodV2Ui';
import { useFoodV2States } from './FoodV2States';
import { s } from './FoodV2Styles';
import { useFoodV2 } from './useFoodV2';
import { TILE_ART } from './FoodV2Art';
import { Icon } from './FoodV2Icons';
import { useFoodScale } from './FoodV2Scale';
import { BUTTON_ROLE } from '../../utils/pressRole';

/** Other shelves shown under the tiles (key -> label), only when they have products. */
const MORE: { key: string; label: string }[] = [
  { key: 'All Groceries', label: 'All products' },
  { key: 'Deals', label: 'Best deals' },
  { key: 'Organic', label: 'Organic' },
  { key: 'Monsoon Wellness Picks', label: LIST_TITLES['Monsoon Wellness Picks'] },
  { key: 'Seeds', label: 'Seeds' },
  // Toys are the Gifts & toys tile now (one entry, no duplicate row here).
  { key: 'Electronics', label: 'Chargers and gadgets' },
];

export default function FoodV2Categories() {
  const { router, isDark, topPad, pageW, c, shadow, pop, catalogue, shopCount, openListing, tiles: allTiles } = useFoodV2();
  const { headerBtn, basketBar, head } = useFoodV2Ui();
  const { isLoading, isFailed, forcedFail, failKind, fetchCatalogue } = useFoodV2();
  const { loadingCard, stateCard, stockingUp } = useFoodV2States();
  const sc = useFoodScale();
  const cols = sc.tileCols;
  // the white inset sits 8 px in from each side (s.inset)
  const widthFor = (n: number) => Math.floor((pageW - 16 - 32 - 10 * (n - 1)) / n);
  const tiles = allTiles.filter(t => shelfItems(t.key, catalogue).length > 0);
  const more = [
    ...MORE.map(m => ({ ...m, n: shelfItems(m.key, catalogue).length })),
    ...ESSENTIAL_AISLES.map(a => ({ key: a, label: chipLabel(a), n: shelfItems(a, catalogue).length })),
  ].filter(m => m.n > 0);
  return (
    <View style={{ flex: 1, backgroundColor: FOOD.headerDeep[0] }}>
      <LinearGradient colors={FOOD.headerDeep} style={{ paddingTop: topPad }}>
        <View style={s.listHead}>
          <PressScale onPress={pop} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole={BUTTON_ROLE} accessibilityLabel="Back" style={s.backBtn}>
            <Icon name="arrow-back" size={22} color="#FFFFFF" />
          </PressScale>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.listTitle} numberOfLines={1} accessibilityRole="header">ZenWe Grocery</Text>
            <Text style={s.listSub} numberOfLines={1}>{catalogue.length ? `${catalogue.length} product${catalogue.length === 1 ? '' : 's'} · delivered to campus` : 'Delivered to campus'}</Text>
          </View>
          {headerBtn('search', 'Search ZenWe Grocery', () => openListing(SEARCH))}
          {headerBtn('cart-outline', 'Basket', () => router.push('/(tabs)/basket?basket=store' as any), shopCount)}
        </View>
        <View style={{ height: 6 }} />
      </LinearGradient>
      <View style={[s.inset, { backgroundColor: c.page }]}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 16, paddingBottom: shopCount > 0 ? sc.barSpace : 32 + sc.insets.bottom }}>
          {/* Nothing to show yet: loading, could not load, or the store has no products. */}
          {!tiles.length && !more.length && (
            isLoading ? loadingCard(4)
              : isFailed ? <View style={{ paddingHorizontal: 16 }}>{stateCard(forcedFail || failKind, fetchCatalogue)}</View>
                : <View style={{ paddingHorizontal: 12 }}>{stockingUp()}</View>
          )}
          {tiles.length > 0 && head('Shop by aisle')}
          {tileRows(tiles, cols).map((row, ri) => (
          <View key={ri} style={[st.grid, ri > 0 && { marginTop: 10 }]}>
            {row.map((t, ti) => {
              const art = TILE_ART[t.key];
              const w = widthFor(row.length);
              const n = shelfItems(t.key, catalogue).length;
              return (
                <Enter key={t.key} index={ri * 3 + ti}>
                <PressScale onPress={() => openListing(t.key)} scaleTo={0.96} style={{ width: w }} accessibilityRole={BUTTON_ROLE} accessibilityLabel={`${t.label}, ${n} item${n === 1 ? '' : 's'}`}>
                  <View style={[st.tile, { backgroundColor: c.card }, shadow, !isDark && st.tileLine]}>
                    <View style={[st.plate, { backgroundColor: art ? art.tint[isDark ? 1 : 0] : c.tile }]}>
                      {art ? <Image source={art.art} style={st.cut} contentFit="contain" accessibilityElementsHidden /> : <Image source={{ uri: t.img }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessibilityElementsHidden />}
                    </View>
                    <Text style={[st.label, { color: isDark ? c.name : '#1F3340' }]} numberOfLines={2}>{t.label}</Text>
                    <Text style={[st.tileCount, { color: c.slate }]} numberOfLines={1}>{n} item{n === 1 ? '' : 's'}</Text>
                  </View>
                </PressScale>
                </Enter>
              );
            })}
          </View>
          ))}
          {more.length > 0 && (
            <View style={{ marginTop: 26 }}>
              {head('More aisles')}
              <View style={[st.list, { backgroundColor: c.card }, shadow]}>
                {more.map((m, i) => (
                  <PressScale key={m.key} onPress={() => openListing(m.key)} scaleTo={0.99} style={[st.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]} accessibilityRole={BUTTON_ROLE} accessibilityLabel={`${m.label}, ${m.n} item${m.n === 1 ? '' : 's'}`}>
                    <Text style={[st.rowText, { color: c.name }]} numberOfLines={1}>{m.label}</Text>
                    <View style={[st.countPill, { backgroundColor: c.soft }]}><Text style={[st.rowCount, { color: isDark ? '#7FDCA3' : FOOD.primary }]}>{m.n}</Text></View>
                    <Icon name="chevron-forward" size={16} color={c.slate} />
                  </PressScale>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      </View>
      {shopCount > 0 && basketBar()}
    </View>
  );
}

const st = StyleSheet.create({
  grid: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  tile: { borderRadius: 14, paddingBottom: 10 },
  tileLine: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(16,40,30,0.08)' },
  tileCount: { fontSize: 11, fontWeight: '500', textAlign: 'center', marginTop: 2 },
  plate: { height: 84, margin: 6, marginBottom: 0, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  cut: { width: '86%', height: '92%' },
  label: { fontSize: 12.5, fontWeight: '600', lineHeight: 16, marginTop: 8, paddingHorizontal: 8, textAlign: 'center' },
  list: { marginHorizontal: 16, borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 16 },
  rowText: { flex: 1, fontSize: 14, fontWeight: '500' },
  rowCount: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  countPill: { minWidth: 28, height: 22, borderRadius: 11, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
});
