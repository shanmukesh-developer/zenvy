/**
 * Groceries tab: the Snacks, Fruits & pickles and Bakeries sections (owner, 26 Nov 2026). Each lists the SHOPS the
 * admins put in that section (store editor "Groceries tab section"; backend utils/shopSections,
 * GET /api/catalogue/stores?section=snacks|fruits_pickles|bakeries) as store cards in the shops-list style
 * (FoodV2Shops); a tap opens the shop's own page with its products (app/restaurant/[id]). Opened from the Groceries
 * landing's "Shop by category" tiles (route 'section' in FoodV2Screen); the back arrow / Android back returns there.
 * A section with no shops yet shows an empty state.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, RefreshControl, Platform } from 'react-native';
import ShimmerLoader from '../../components/ShimmerLoader';
import { LinearGradient } from 'expo-linear-gradient';
import { CachedImage as Image } from '../../components/SafeImage';
import { PressScale } from '../../modules/others/motion';
import { useSWRJson } from '../../utils/swrCache';
import { BUTTON_ROLE } from '../../utils/pressRole';
import { FOOD } from './foodV2Theme';
import { FALLBACK_IMG, etaText, fmtShortClock, type ShopSectionKey } from './FoodV2Data';
import { useFoodScale } from './FoodV2Scale';
import { useFoodV2 } from './useFoodV2';
import { useFoodV2Ui, Enter } from './FoodV2Ui';
import { Icon } from './FoodV2Icons';
import { s } from './FoodV2Styles';

export type { ShopSectionKey };
export const SHOP_SECTION_COPY: Record<ShopSectionKey, { title: string; noun: string; hints: string[] }> = {
  snacks: { title: 'Snacks', noun: 'snack shops', hints: ['Find a snack shop', 'Chips, namkeen and more'] },
  fruits_pickles: { title: 'Fruits & pickles', noun: 'fruit and pickle shops', hints: ['Find a fruit or pickle shop', 'Fresh fruits, home pickles'] },
  bakeries: { title: 'Bakeries', noun: 'bakeries', hints: ['Find a bakery', 'Cakes, breads and puffs'] },
};

type Shop = {
  id: string; name: string; imageUrl: string | null; logoUrl: string | null; rating: number | null; description: string | null;
  isOpen: boolean; opensAt: string | null; takesSlotOrders: boolean; nextSlotLabel: string | null; deliveryTime: string | null; itemCount: number;
};
const toShops = (raw: any): Shop[] => (Array.isArray(raw) ? raw : [])
  .filter((x: any) => x && (x.id || x._id) && typeof x.name === 'string')
  .map((x: any) => ({
    id: String(x.id || x._id), name: x.name, imageUrl: x.imageUrl || null, logoUrl: x.logoUrl || null,
    rating: Number(x.rating) > 0 ? Number(x.rating) : null, description: typeof x.description === 'string' ? x.description : null,
    isOpen: x.isOpen !== false, opensAt: typeof x.opensAt === 'string' ? x.opensAt : null,
    takesSlotOrders: !!x.takesSlotOrders, nextSlotLabel: typeof x.nextSlotLabel === 'string' ? x.nextSlotLabel : null,
    deliveryTime: etaText(x.deliveryTime), itemCount: Number(x.itemCount) || 0,
  }))
  // Open (or taking orders for the next slot) first, then by name.
  .sort((a, b) => Number(b.isOpen || b.takesSlotOrders) - Number(a.isOpen || a.takesSlotOrders) || a.name.localeCompare(b.name));

function FoodV2SectionShops({ section }: { section: ShopSectionKey }) {
  const { router, isDark, c, topPad, pop, shopCount, groceryOn, bakeryOn, mounted } = useFoodV2();
  const { headerBtn, basketBar } = useFoodV2Ui();
  const sc = useFoodScale();
  const copy = SHOP_SECTION_COPY[section];
  const paused = section === 'bakeries' ? !bakeryOn : !groceryOn;
  const swr = useSWRJson<any[]>(`/api/catalogue/stores?section=${section}`, { freshMs: 30_000 });
  const shops = useMemo(() => toShops(swr.data), [swr.data]);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const shown = needle ? shops.filter(x => x.name.toLowerCase().includes(needle) || (x.description || '').toLowerCase().includes(needle)) : shops;
  const loading = swr.loading && !swr.data;
  const failed = !swr.data && !!swr.error && !swr.loading;
  // Pull to refresh: shop hours and open state change through the day.
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    try { await swr.refresh({ silent: true }); } finally { if (mounted.current) setRefreshing(false); }
  };
  const openCount = shops.filter(x => x.isOpen || x.takesSlotOrders).length;
  const one = (n: number) => (n === 1 ? copy.noun.replace(/ies$/, 'y').replace(/s$/, '') : copy.noun);
  const subLine = loading ? `Finding ${copy.noun}…`
    : needle ? `${shown.length} of ${shops.length} ${one(shops.length)}`
      : shops.length && openCount < shops.length ? `${shops.length} ${one(shops.length)} · ${openCount} open now`
        : `${shops.length} ${one(shops.length)} delivering to campus`;

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      {/* Back to the Groceries landing (the arrow here; Android back pops the same stack). */}
      <LinearGradient colors={FOOD.headerDeep} style={{ paddingTop: topPad }}>
        <View style={st.bar}>
          <PressScale onPress={pop} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole={BUTTON_ROLE} accessibilityLabel="Back" style={s.backBtn}>
            <Icon name="arrow-back" size={22} color="#FFFFFF" />
          </PressScale>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.barTitle} numberOfLines={1} accessibilityRole="header">{copy.title}</Text>
            <Text style={st.barSub} numberOfLines={1} accessibilityLiveRegion="polite">{subLine}</Text>
          </View>
          {/* The search icon turns into a close icon while the search row is open. */}
          {!paused && shops.length > 1 && headerBtn(searching ? 'close' : 'search', searching ? 'Close search' : `Search ${copy.noun}`, () => { if (searching) setQ(''); setSearching(v => !v); })}
          {headerBtn('cart-outline', 'Basket', () => router.push('/(tabs)/basket?basket=store' as any), shopCount)}
        </View>
      </LinearGradient>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: shopCount > 0 ? sc.barSpace : 40 + sc.insets.bottom }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        refreshControl={paused ? undefined : <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={isDark ? '#7FDCA3' : FOOD.primary} colors={[FOOD.primary]} progressBackgroundColor={isDark ? '#1D1D20' : '#FFFFFF'} />}>
        <View style={{ padding: 16, gap: 14 }}>
          {searching && (
            <View style={[st.searchRow, { backgroundColor: c.field, borderColor: c.line }]}>
              <Icon name="search" size={18} color={c.slate} />
              <TextInput
                autoFocus
                value={q}
                onChangeText={setQ}
                placeholder={copy.hints[0]}
                placeholderTextColor={c.slate}
                style={[st.searchInput, { color: c.title }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
                accessibilityLabel={`Search ${copy.noun}`}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                selectionColor={FOOD.primary}
                maxLength={40}
              />
              {!!q && (
                <PressScale onPress={() => setQ('')} accessibilityRole={BUTTON_ROLE} accessibilityLabel="Clear search" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Icon name="close-circle" size={18} color={c.slate} />
                </PressScale>
              )}
            </View>
          )}
          {paused ? (
            <View style={[s.emptyCard, { backgroundColor: c.soft }]}>
              <View style={[s.emptyIcon, { backgroundColor: c.card }]}><Icon name="time-outline" size={30} color={isDark ? '#7FDCA3' : FOOD.primary} /></View>
              <Text style={[s.emptyTitle, { color: c.title }]} accessibilityRole="header">{copy.title} {copy.title.includes('&') || copy.title.endsWith('s') ? 'are' : 'is'} paused</Text>
              <Text style={[s.emptyText, { color: c.slate }]}>Delivery from these shops is paused right now. Please check back soon.</Text>
            </View>
          ) : loading ? (
            // Card-shaped placeholders (cover, name, meta) so the page does not jump when the shops arrive.
            <View style={{ gap: 14 }} accessible accessibilityLabel={`Finding ${copy.noun}`} accessibilityState={{ busy: true }}>
              {[0, 1].map(i => (
                <View key={i} style={[st.card, { backgroundColor: c.card, borderColor: c.line }]}>
                  <ShimmerLoader width="100%" height={132} borderRadius={0} />
                  <View style={{ padding: 14, gap: 8 }}>
                    <ShimmerLoader width="55%" height={14} borderRadius={6} />
                    <ShimmerLoader width="35%" height={10} borderRadius={5} />
                  </View>
                </View>
              ))}
            </View>
          ) : failed ? (
            <View style={[s.emptyCard, { backgroundColor: c.soft }]}>
              <View style={[s.emptyIcon, { backgroundColor: c.card }]}><Icon name="wifi-off" size={30} color={isDark ? '#7FDCA3' : FOOD.primary} /></View>
              <Text style={[s.emptyTitle, { color: c.title }]} accessibilityRole="header">Could not load the shops</Text>
              <Text style={[s.emptyText, { color: c.slate }]}>Check your connection and try again.</Text>
              <PressScale onPress={() => swr.refresh({ silent: false })} accessibilityRole={BUTTON_ROLE} accessibilityLabel="Try again" style={[s.emptyBtn, { backgroundColor: FOOD.cta, flexDirection: 'row', gap: 6 }]}>
                <Icon name="refresh" size={15} color="#FFFFFF" strokeWidth={2} />
                <Text style={s.emptyBtnText}>Try again</Text>
              </PressScale>
            </View>
          ) : shown.length === 0 ? (
            <View style={[s.emptyCard, { backgroundColor: c.soft }]}>
              <View style={[s.emptyIcon, { backgroundColor: c.card }]}><Icon name={needle ? 'search-outline' : 'storefront-outline'} size={30} color={isDark ? '#7FDCA3' : FOOD.primary} /></View>
              <Text style={[s.emptyTitle, { color: c.title }]} accessibilityRole="header">{needle ? 'No shops match' : 'No shops here yet'}</Text>
              <Text style={[s.emptyText, { color: c.slate }]}>{needle ? `Nothing called "${q.trim()}". Try another name.` : `${copy.title} shops are being added. Please check back soon.`}</Text>
              {!!needle && (
                <PressScale style={[s.emptyGhost, { borderColor: FOOD.primary }]} onPress={() => setQ('')} accessibilityRole={BUTTON_ROLE} accessibilityLabel="Clear the search">
                  <Text style={[s.emptyGhostText, { color: isDark ? '#7FDCA3' : FOOD.primary }]}>Show all {copy.noun}</Text>
                </PressScale>
              )}
            </View>
          ) : shown.map((shop, idx) => {
            const open = shop.isOpen || shop.takesSlotOrders;
            const opens = fmtShortClock(shop.opensAt);
            const status = shop.isOpen ? 'Open now' : shop.takesSlotOrders ? (shop.nextSlotLabel ? `Next delivery ${shop.nextSlotLabel}` : 'Taking orders for the next slot') : (opens ? `Opens ${opens}` : 'Closed now');
            return (
              <Enter key={shop.id} index={idx}>
              <PressScale
                onPress={() => router.push(`/restaurant/${shop.id}` as any)}
                scaleTo={0.98}
                accessibilityRole={BUTTON_ROLE}
                accessibilityLabel={`${shop.name}, ${status}${shop.rating ? `, rated ${shop.rating.toFixed(1)}` : ''}${shop.deliveryTime ? `, ${shop.deliveryTime}` : ''}. Open the shop`}
                style={[st.card, { backgroundColor: c.card, borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)' }, !isDark && st.cardLift]}
              >
                <View style={st.coverWrap}>
                  {shop.imageUrl || !shop.logoUrl ? (
                    <Image source={{ uri: shop.imageUrl || FALLBACK_IMG }} style={[st.cover, !open && { opacity: 0.55 }]} accessibilityElementsHidden />
                  ) : (
                    <View style={[st.cover, st.logoBand, { backgroundColor: isDark ? 'rgba(76,193,122,0.10)' : '#EEF7F1' }, !open && { opacity: 0.55 }]}>
                      <Image source={{ uri: shop.logoUrl }} style={st.bandLogo} accessibilityElementsHidden />
                    </View>
                  )}
                  {!!shop.logoUrl && !!shop.imageUrl && (
                    <View style={[st.logoWrap, { backgroundColor: c.card }]}>
                      <Image source={{ uri: shop.logoUrl }} style={st.logo} accessibilityElementsHidden />
                    </View>
                  )}
                  {!open && (
                    <View style={st.closedPill}>
                      <Icon name="time-outline" size={12} color="#FFFFFF" strokeWidth={2} />
                      <Text style={st.closedText}>{status}</Text>
                    </View>
                  )}
                </View>
                <View style={[st.body, { paddingTop: shop.logoUrl && shop.imageUrl ? 28 : 14 }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[st.name, { color: c.title }]} numberOfLines={1}>{shop.name}</Text>
                    <Text style={[st.meta, { color: c.slate }]} numberOfLines={1}>
                      {[shop.description, shop.itemCount ? `${shop.itemCount} item${shop.itemCount === 1 ? '' : 's'}` : null, shop.deliveryTime].filter(Boolean).join(' · ') || 'See the menu'}
                    </Text>
                    {open && (
                      <View style={st.openRow}>
                        <View style={[st.openDot, { backgroundColor: isDark ? '#5CCB85' : '#1F9D55' }]} />
                        <Text style={[st.meta, st.openText, { color: isDark ? '#7FDCA3' : FOOD.primary }]} numberOfLines={1}>{status}</Text>
                      </View>
                    )}
                  </View>
                  {!!shop.rating && (
                    <View style={[st.rating, { backgroundColor: FOOD.primary }]}>
                      <Icon name="star" size={12} color="#FFFFFF" />
                      <Text style={st.ratingText}>{shop.rating.toFixed(1)}</Text>
                    </View>
                  )}
                  <View style={[st.chev, { backgroundColor: c.soft }]}><Icon name="chevron-forward" size={16} color={isDark ? '#7FDCA3' : FOOD.primary} /></View>
                </View>
              </PressScale>
              </Enter>
            );
          })}
        </View>
      </ScrollView>
      {shopCount > 0 && basketBar()}
    </View>
  );
}
export default React.memo(FoodV2SectionShops);

const st = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 14 },
  barTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '700', letterSpacing: -0.2 },
  barSub: { color: 'rgba(255,255,255,0.8)', fontSize: 12.5, fontWeight: '500', marginTop: 1 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 23, borderWidth: 1, paddingHorizontal: 16, height: 46 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 0 },
  card: { borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  cardLift: Platform.select<any>({
    web: { boxShadow: '0px 1px 2px rgba(16,40,30,0.05), 0px 6px 18px rgba(16,40,30,0.07)' },
    default: { shadowColor: '#0F2A1E', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 2 },
  }),
  coverWrap: { overflow: 'visible' },
  cover: { width: '100%', height: 132 },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  openDot: { width: 7, height: 7, borderRadius: 4 },
  openText: { marginTop: 0, fontWeight: '600' },
  chev: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  logoWrap: { position: 'absolute', left: 14, bottom: -22, width: 52, height: 52, borderRadius: 14, padding: 3, elevation: 3, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  logo: { width: '100%', height: '100%', borderRadius: 11 },
  logoBand: { alignItems: 'center', justifyContent: 'center' },
  bandLogo: { width: 96, height: 96, borderRadius: 22 },
  closedPill: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(15,23,42,0.82)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  closedText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  body: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 28, paddingBottom: 14 },
  name: { fontSize: 16.5, fontWeight: '700' },
  meta: { fontSize: 12.5, marginTop: 2 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3 },
  ratingText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
