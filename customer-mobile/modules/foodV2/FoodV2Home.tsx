/**
 * Food & groceries v2: home (green header, notice, hero, categories and the home shelves).
 * The header scrolls with the page under the edge-to-edge status bar. StatusBarScrim keeps an opaque
 * header-green backdrop behind the clock at all times (same colour as the header top, so the page at rest
 * looks unchanged), so the header and the section pills never show under the clock and the status icons.
 * Others → Food & groceries (modules/foodV2).
 */
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Platform, Alert, Modal, useWindowDimensions, BackHandler, RefreshControl } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import Svg, { Path } from 'react-native-svg';
import { useRouter, useFocusEffect } from 'expo-router';
import { CachedImage as Image } from '../../components/SafeImage';
import ShimmerLoader from '../../components/ShimmerLoader';
import { PressScale, BounceOnChange, FadeInUp, SlowLoadHint } from '../../modules/others/motion';
import { useCart, isCustomRequest } from '../../context/CartContext';
import { apiFetch, readJson } from '../../utils/auth';
import { API_URL } from '../../constants/api';
import { readCache } from '../../utils/swrCache';
import { useConnectionState } from '../../utils/offlineStatus';
import { useTopInset } from '../../utils/useTopInset';
import { FOOD } from './foodV2Theme';
import { FOOD_IMG, StorefrontArt, WaveArt, LoadingDots } from './FoodV2Kit';
import { IonName, Item, SHOP_TYPES, CATALOGUE_CACHE_KEY, FALLBACK_IMG, MEGA_BASKET_VENDOR, WISHLIST_KEY, toItem, toList, groupIN, fmt, sentence, offLabel, fmtShortClock, squash, Shelf, SHELVES, shelfItems, SEARCH, SEARCH_HINTS, TILES, Hero, HEROES, LIST_TITLES, AISLES, aisleOf, SHORT_CHIP, chipLabel, FRESH_CATS, GROUP_ORDER, groupOf, BRANDS, TOY_TILES, HEALTH_TILES, ESSENTIAL_AISLES, HERO_BG, LHERO_BG, Route, DemoState, Saved } from './FoodV2Data';
import { s } from './FoodV2Styles';
import { useFoodV2 } from './useFoodV2';
import { useFoodV2Ui, Enter, useHint } from './FoodV2Ui';
import { useFoodV2States } from './FoodV2States';
import { HomeHeader, HomeBandHero, CategoryTiles } from './FoodV2HomeTop';
import { useFoodScale } from './FoodV2Scale';
import { Icon } from './FoodV2Icons';
import StatusBarScrim from '../../components/StatusBarScrim';
import { FOOD_HEADER } from './FoodV2SectionHeader';
import { BUTTON_ROLE } from '../../utils/pressRole';
import { samplesFor } from './foodV2Demo';

export default function FoodV2Home() {
  const { router, isDark, m, topPad, winW, pageW, conn, cart, addToCart, updateQuantity, clearCart, mounted, c, shadow, greenGlow, stack, setStack, route, push, pop, homeKey, setHomeKey, reset, demo, setDemo, savedSheet, setSavedSheet, savedSample, setSavedSample, catalogue, setCatalogue, status, setStatus, storeHours, setStoreHours, fromNet, fetchCatalogue, saved, setSaved, loadSaved, savedIds, persistSaved, toggleSaved, qtyOf, closedLabel, addProduct, decProduct, storeIds, shopLines, shopCount, shopTotal, cartCount, query, setQuery, chip, setChip, chipsOpen, setChipsOpen, aisle, setAisle, savedChip, setSavedChip, openListing, openProduct, inStock, closedShare, allClosed, someClosed, earliestOpen, hasShelf, dealShelf, topDeal, fromPrice, upTo, failKind, forcedFail, isLoading, isFailed, isEmpty, sampleSaved, savedResolved, savedGroup, savedCounts, savedChips, clean, forceDark, groceryOn } = useFoodV2();
  const { headerBtn, chipOnWhite, chipOnGreen, head, addControl, priceRow, productRow, productCard, miniTile, basketBar } = useFoodV2Ui();
  const { loadingCard, stateCard, stockingUp } = useFoodV2States();
  const sc = useFoodScale();
  // Pull to refresh: the same catalogue fetch the screen runs on open (prices, stock and shop hours).
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await fetchCatalogue(); } finally { if (mounted.current) setRefreshing(false); }
  }, [fetchCatalogue, mounted]);
  const renderHome = () => {
    const showNote = (allClosed || someClosed) && !isLoading && !isFailed && !isEmpty;
    const heroH = 184;
    const bandH = (showNote ? 74 : 0) + 6 + Math.round(heroH * 0.6);
    const tiles = TILES.filter(t => hasShelf(t.key));
    const rows = tiles.length === 5 ? [tiles.slice(0, 3), tiles.slice(3)] : tiles.length === 4 ? [tiles.slice(0, 2), tiles.slice(2)] : tiles.length === 6 ? [tiles.slice(0, 3), tiles.slice(3)] : [tiles];
    const w3 = Math.floor((pageW - 32 - 20) / 3);
    const toyItems = shelfItems('Toys', catalogue);
    const toyTiles = TOY_TILES.map(t => ({ ...t, items: shelfItems(t.title, catalogue) })).filter(t => t.items.length > 0).slice(0, 3);
    const seeds = shelfItems('Seeds', catalogue);
    const oils = shelfItems('Edible Oils & Ghee', catalogue);
    const trio = [
      seeds.length ? { key: 'Seeds', label: 'Seeds', sub: fromPrice(seeds), img: seeds[0].image } : null,
      dealShelf.length ? { key: 'Deals', label: 'Best deals', sub: upTo(dealShelf) || fromPrice(dealShelf), img: dealShelf[0].image } : null,
      oils.length ? { key: 'Edible Oils & Ghee', label: 'Cooking oils & ghee', sub: fromPrice(oils), img: oils[0].image } : null,
    ].filter(Boolean) as { key: string; label: string; sub: string | null; img: string | null }[];
    const healthTiles = HEALTH_TILES.filter(h => hasShelf(h.name));
    const healthItems = healthTiles.flatMap(h => shelfItems(h.name, catalogue));
    const wellness = shelfItems('Monsoon Wellness Picks', catalogue);
    // A thin wellness rail ends with its samples (tagged; a tap opens the sample sheet). "From ₹" stays real-only.
    const wellnessSamples = samplesFor('Monsoon Wellness Picks', wellness);
    const aisles = ESSENTIAL_AISLES.filter(a => shelfItems(a, catalogue).length > 0);

    return (
      <View style={{ flex: 1 }}>
      <ScrollView key={homeKey} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: shopCount > 0 ? sc.barSpace : 32 + sc.insets.bottom }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={isDark ? '#7FDCA3' : FOOD.primary} colors={[FOOD.primary]} progressBackgroundColor={isDark ? '#1D1D20' : '#FFFFFF'} />}>
        <HomeHeader />
        {isLoading ? (
          <View style={{ backgroundColor: FOOD.header[1], paddingTop: 4 }}>
            <View style={[s.innerSurface, { backgroundColor: c.page }]}>{loadingCard(5)}</View>
          </View>
        ) : isFailed ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 20 }}>{stateCard(forcedFail || failKind, fetchCatalogue)}</View>
        ) : isEmpty ? (
          // ZenWe Grocery has nothing yet (or groceries are paused): the section tiles still lead to the shops.
          <>
            <CategoryTiles />
            {groceryOn && <View style={{ padding: 12 }}>{stockingUp()}</View>}
          </>
        ) : (
          <>
            {groceryOn && <HomeBandHero />}
            <CategoryTiles />

            {/* ── Top deal ── */}
            {!!topDeal && (
              <View style={s.sec}>
                {/* The saving line is the product's own MRP difference (shown only when it has an MRP). */}
                {head('Top deal', { sub: topDeal.originalPrice ? `Save ${fmt(Math.round(topDeal.originalPrice - topDeal.price))} on this one` : null, onAll: () => openListing('Deals'), label: 'All deals' })}
                <View style={{ paddingHorizontal: 16 }}>{productRow(topDeal, { plate: 96 })}</View>
              </View>
            )}

            {/* ── Shop by brand ── */}
            {BRANDS.some(b => hasShelf(b.name)) && (
              <View style={s.sec}>
                {head('Shop by brand')}
                <ScrollView horizontal style={s.hScroll} showsHorizontalScrollIndicator={false} contentContainerStyle={s.brandRail}>
                  {BRANDS.filter(b => hasShelf(b.name)).map(b => (
                    <PressScale key={b.name} onPress={() => openListing(b.name)} scaleTo={0.94} style={s.brand} accessibilityRole={BUTTON_ROLE} accessibilityLabel={`Shop ${b.name}`}>
                      <View style={[s.brandCircle, { backgroundColor: c.card }, shadow, isDark && { borderColor: c.line }]}><Image source={{ uri: b.img }} style={s.brandImg} resizeMode="cover" accessibilityElementsHidden /></View>
                      <Text style={[s.brandName, { color: c.name }]} numberOfLines={1}>{b.name}</Text>
                    </PressScale>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* ── Toys & sports ── */}
            {toyTiles.length > 0 && (
              <View style={s.sec}>
                {/* See all opens the same listing as the Gifts & toys tile (the main entry), not a second toys list */}
                {head('Toys & sports', { sub: upTo(toyItems) || fromPrice(toyItems), onAll: () => openListing('Gifts & toys') })}
                <View style={s.tileWrap}>{toyTiles.map(t => miniTile(t.title, sentence(t.title), null, t.img, () => openListing(t.title), w3))}</View>
              </View>
            )}

            {/* ── Seeds / Best deals / Cooking oils ── */}
            {trio.length > 0 && (
              <View style={[s.sec, s.tileWrap]}>
                {trio.map(t => miniTile(t.key, t.label, t.sub, t.img || FALLBACK_IMG, () => openListing(t.key), w3, true))}
              </View>
            )}

            {/* ── Better health ── */}
            {healthTiles.length > 0 && (
              <View style={s.sec}>
                {head('Better health', { sub: upTo(healthItems) || fromPrice(healthItems), onAll: () => openListing('Health') })}
                <ScrollView horizontal style={s.hScroll} showsHorizontalScrollIndicator={false} contentContainerStyle={s.tileRail}>
                  {healthTiles.map(h => { const first = shelfItems(h.name, catalogue).find(p => p.image); return miniTile(h.name, h.label, null, first?.image || h.img, () => openListing(h.name), w3, !!first); })}
                </ScrollView>
              </View>
            )}

            {/* ── Wellness picks (real products) ── */}
            {wellness.length + wellnessSamples.length > 0 && (
              <View style={s.sec}>
                {head('Wellness picks', { sub: fromPrice(wellness), onAll: () => openListing('Monsoon Wellness Picks') })}
                <ScrollView horizontal style={s.hScroll} showsHorizontalScrollIndicator={false} contentContainerStyle={s.tileRail}>
                  {wellness.slice(0, 8).map(p => miniTile(p.id, p.name, fmt(p.price), p.image || FALLBACK_IMG, () => openProduct(p), w3, true))}
                  {wellnessSamples.slice(0, Math.max(0, 8 - wellness.length)).map(p => miniTile(p.id, p.name, null, p.art || FALLBACK_IMG, () => openProduct(p), w3, true, true))}
                </ScrollView>
              </View>
            )}

            {/* Owner, 14 Nov 2026: the "Daily essentials" section opened the removed "All groceries" page; it is gone. */}

            {/* Closing note: how campus delivery works (COD + Wallet are the app's only payment ways). */}
            <View style={[st.footNote, { borderTopColor: c.line }]} accessible accessibilityLabel="Delivered to your hostel. Pay by cash on delivery or ZenWe Wallet. Delivery fee is shown in the basket.">
              <Icon name="truck" size={16} color={c.slate} />
              <Text style={[st.footText, { color: c.slate }]}>Delivered to your hostel · Pay by cash or ZenWe Wallet · Delivery fee shown in the basket</Text>
            </View>
          </>
        )}
      </ScrollView>
      <StatusBarScrim color={FOOD_HEADER.top} />
      </View>
    );
  };

  return renderHome();
}

const st = StyleSheet.create({
  footNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginHorizontal: 16, marginTop: 28, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  footText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '500' },
});
