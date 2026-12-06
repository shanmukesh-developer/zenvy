// Local tab (owner, 10 Nov 2026, from the approved replica docs/prototypes/local-tab-2026-11-10): only the folder-tab
// switch comes from Home; In-Campus | Local sit where Home has Non-veg | Veg. Very light colours that follow the diet
// picked on Home (components/local/dietLightTheme). In-Campus lists every campus counter (GET
// /api/campus-booking/stalls) as simple rows; Local shows the stalls near campus (components/CampusBitesSection, page
// layout). Real data only: no sample counters or stalls.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import ActivityIndicator from '../../components/ZenLoader'; // ZenWe loader (bowl + steam) in place of the circular spinner
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import TabBackButton from '../../components/TabBackButton';
import SafeImage from '../../components/SafeImage';
import CampusBitesSection, { type CampusBitesSectionHandle } from '../../components/CampusBitesSection';
import { FloatingBasketBar, FloatingBasketButton } from '../../components/FloatingBasket';
import { FlareCorner } from '../../components/home/HomeRedesign2026';
import { useDietLight } from '../../components/local/dietLightTheme';
import { useTheme } from '../../context/ThemeContext';
import { type BasketKind } from '../../context/CartContext';
import { surfaceShadow } from '../../constants/theme';
import { cbApi, type CbStall } from '../../modules/campusBooking/cbApi';
import { hhmm12 } from '../../modules/campusBooking/cbTheme';
import { useCbSignIn } from '../../modules/campusBooking/cbKit';
import { resolveMediaUrl } from '../../utils/imageUpload';
import { isReduceMotionOn } from '../../utils/reduceMotion';
import { peekCache, RESTAURANTS_CACHE_KEY } from '../../utils/swrCache';
import { useTopInset } from '../../utils/useTopInset';
import StatusBarScrim from '../../components/StatusBarScrim';
import { useCollege } from '../../utils/college';

const EMPTY: any[] = [];
const IMG_H = 84;
type LocalTabKey = 'campus' | 'local';
type IconName = React.ComponentProps<typeof Ionicons>['name'];
let counterMemo: CbStall[] | null = null;
// Web: no browser focus ring inside the rounded search field (the accent border shows focus).
const WEB_NO_OUTLINE: any = Platform.OS === 'web' ? { outlineStyle: 'none' } : null;

/** A gentle press: the card sinks to 98% and springs back (still when the OS asks for less motion). */
function PressCard({ onPress, style, children, accessibilityLabel, accessibilityHint }: { onPress: () => void; style: any; children: React.ReactNode; accessibilityLabel: string; accessibilityHint?: string }) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => {
    if (isReduceMotionOn()) return;
    Animated.spring(scale, { toValue: v, speed: 40, bounciness: 4, useNativeDriver: true }).start();
  };
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={() => to(0.98)}
        onPressOut={() => to(1)}
        style={({ pressed }) => [style, pressed && { opacity: 0.92 }]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** One counter as a simple row: photo with the logo on its corner, name, type, place, open state. */
function CounterRow({ s, onPress }: { s: CbStall; onPress: () => void }) {
  const d = useDietLight();
  const { colors } = useTheme();
  const img = resolveMediaUrl(s.imageUrl) || resolveMediaUrl(s.logoUrl);
  const logo = s.imageUrl ? resolveMediaUrl(s.logoUrl) : null;
  const opens = hhmm12(s.opensAt);
  const closes = hhmm12(s.closesAt);
  const status = s.isOpen ? (closes ? `Open · closes ${closes}` : 'Open now') : opens ? `Closed · opens ${opens}` : 'Closed now';
  // The first tag only when it adds something ("Snacks & Bakery · bakery" said bakery twice), capitalised like the category.
  const tag0 = String(s.tags?.[0] || '').trim();
  const tagAdds = tag0 && !String(s.categoryLabel || '').toLowerCase().includes(tag0.toLowerCase());
  const type = [s.categoryLabel, tagAdds ? tag0.charAt(0).toUpperCase() + tag0.slice(1) : null].filter(Boolean).join(' · ');
  // Real numbers only: a rating once someone rated it, the item count once the menu has items, the prep time while open.
  const rated = s.rating != null && s.rating > 0 && (s.ratingCount || 0) > 0;
  const items = s.itemCount && s.itemCount > 0 ? `${s.itemCount} ${s.itemCount === 1 ? 'item' : 'items'}` : null;
  const prep = s.isOpen && s.prepMinutes > 0 ? `Ready in about ${s.prepMinutes} min` : null;
  // The status pill already says "Closed · opens 11:00 AM": show the store's own reason only when it adds something.
  const reason = !s.isOpen && s.closedReason && !/closed right now|opens?\s+(at|by)/i.test(s.closedReason) ? s.closedReason.trim() : null;
  // Owner, 13 Nov 2026 ("image ki ratio petu"): the photo keeps its own shape instead of being cropped to a square
  // ("ESCAF"): the frame is 84 px tall and as wide as the photo's ratio allows (square up to 16:9).
  const [ratio, setRatio] = useState(1);
  const frameW = Math.round(IMG_H * ratio);
  const frame = { width: frameW, height: IMG_H };
  const neutralPill = d.isDark ? 'rgba(255,255,255,0.06)' : d.mute;
  const label = [s.name, type, s.location, status, rated ? `rated ${s.rating!.toFixed(1)} from ${s.ratingCount} ratings` : null, s.itemCount === 0 ? 'menu coming soon' : null].filter(Boolean).join('. ');
  return (
    <PressCard
      onPress={onPress}
      style={[st.row, { backgroundColor: d.isDark ? colors.card : '#FFFFFF', borderColor: d.isDark ? d.edge : d.line }, surfaceShadow(d.isDark, true)]}
      accessibilityLabel={label}
      accessibilityHint="Opens the counter's menu"
    >
      <View style={[st.rowImgWrap, frame]}>
        <View style={[st.rowImgFrame, frame, { borderColor: d.isDark ? 'rgba(255,255,255,0.12)' : d.line, backgroundColor: d.soft }, !s.isOpen && st.dim]}>
          {img ? <SafeImage source={{ uri: img }} style={frame} contentFit="cover" maxWidth={320} placeholderIcon="storefront-outline"
            onLoad={(e: any) => { const w = e?.source?.width; const h = e?.source?.height; if (w > 0 && h > 0) setRatio(Math.min(16 / 9, Math.max(1, w / h))); }} /> : (
            <View style={[frame, st.center]}><Ionicons name="storefront-outline" size={28} color={d.acc} /></View>
          )}
        </View>
        {logo ? <SafeImage source={{ uri: logo }} style={[st.rowLogo, { borderColor: d.isDark ? colors.card : '#FFFFFF' }]} maxWidth={80} placeholderIcon="storefront-outline" /> : null}
      </View>
      <View style={st.rowBody}>
        <View style={st.nameLine}>
          <Text style={[st.rowName, { color: colors.text }]} numberOfLines={2}>{s.name}</Text>
          {rated ? (
            <View style={[st.rate, { backgroundColor: d.soft }]}>
              <Ionicons name="star" size={10} color={d.acc} />
              <Text style={[st.rateText, { color: d.acc }]}>{s.rating!.toFixed(1)}</Text>
            </View>
          ) : null}
        </View>
        {type || items ? <Text style={[st.rowMeta, { color: colors.textSecondary }]} numberOfLines={2}>{[type, items].filter(Boolean).join(' · ')}</Text> : null}
        {s.location ? (
          <View style={st.placeLine}>
            <Ionicons name="location-outline" size={12} color={colors.textSecondary} />
            <Text style={[st.rowMeta, st.placeText, { color: colors.textSecondary }]} numberOfLines={1}>{s.location}</Text>
          </View>
        ) : null}
        <View style={st.pills}>
          {/* Owner, 10 Nov 2026: no green - open uses the diet accent, closed is plain grey. */}
          <View style={[st.pill, { backgroundColor: s.isOpen ? d.soft : neutralPill }]}>
            <View style={[st.pillDot, { backgroundColor: s.isOpen ? d.acc : (d.isDark ? '#8A8A93' : '#A3A7B3') }]} />
            <Text style={[st.pillText, { color: s.isOpen ? d.acc : (d.isDark ? d.muteInk : colors.textSecondary) }]}>{status}</Text>
          </View>
          {prep ? (
            <View style={[st.pill, { backgroundColor: neutralPill }]}>
              <Ionicons name="hourglass-outline" size={11} color={colors.textSecondary} />
              <Text style={[st.pillText, { color: colors.textSecondary }]}>{prep}</Text>
            </View>
          ) : null}
          {s.itemCount === 0 ? <View style={[st.pill, { backgroundColor: neutralPill }]}><Text style={[st.pillText, { color: colors.textSecondary }]}>Menu coming soon</Text></View> : null}
        </View>
        {reason ? <Text style={[st.reason, { color: colors.textSecondary }]} numberOfLines={2}>{reason}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={d.isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.25)'} style={st.chev} />
    </PressCard>
  );
}

/** Loading rows in the counter row's exact shape (still blocks, no shine). */
function CounterSkeleton() {
  const d = useDietLight();
  const { colors } = useTheme();
  const block = d.isDark ? 'rgba(255,255,255,0.07)' : d.mute;
  return (
    <View style={[st.row, { backgroundColor: d.isDark ? colors.card : '#FFFFFF', borderColor: d.isDark ? d.edge : d.line }]} accessible={false}>
      <View style={[st.skelImg, { backgroundColor: block }]} />
      <View style={[st.rowBody, { gap: 8, justifyContent: 'center' }]}>
        <View style={[st.skelLine, { width: '62%', height: 14, backgroundColor: block }]} />
        <View style={[st.skelLine, { width: '44%', backgroundColor: block }]} />
        <View style={[st.skelLine, { width: 96, height: 20, borderRadius: 999, backgroundColor: block }]} />
      </View>
    </View>
  );
}

export default function LocalScreen() {
  const router = useRouter();
  const d = useDietLight();
  const { isDark, colors } = useTheme();
  const topPad = useTopInset();
  // Status-bar backdrop once the page scrolls under the clock (phone test 6 Dec 2026).
  const scrollY = useRef(new Animated.Value(0)).current;
  const { requireSignIn } = useCbSignIn();
  const [tab, setTab] = useState<LocalTabKey>('campus');
  // In-Campus Booking is for SRM AP students only (owner, 5 Dec 2026): an Amrita student sees only Local, with no
  // In-Campus tab and no Bookings button (the server also returns no counters and refuses bookings for Amrita).
  const campusOff = useCollege() === 'amrita';
  const view: LocalTabKey = campusOff ? 'local' : tab;
  const pop = useRef(new Animated.Value(1)).current;
  // The panel's two info lines fade across when the tab changes.
  const infoFade = useRef(new Animated.Value(1)).current;
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [counters, setCounters] = useState<CbStall[] | null>(counterMemo);
  const [counterError, setCounterError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [seed] = useState<any[]>(() => peekCache<any[]>(RESTAURANTS_CACHE_KEY) || EMPTY);
  const stallsRef = useRef<CampusBitesSectionHandle>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadCounters = useCallback(async () => {
    try {
      const r = await cbApi.stalls();
      counterMemo = r.stalls || [];
      setCounters(counterMemo);
      setCounterError(null);
    } catch (e: any) {
      setCounterError(e?.message || 'Could not load the counters.');
    }
  }, []);
  const retry = useCallback(async () => {
    setRetrying(true);
    try { await loadCounters(); } finally { setRetrying(false); }
  }, [loadCounters]);
  const [focusedAt, setFocusedAt] = useState(() => Date.now());
  useFocusEffect(useCallback(() => { setFocusedAt(Date.now()); void loadCounters(); }, [loadCounters]));
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await Promise.all([loadCounters(), stallsRef.current?.refresh()]); } finally { setRefreshing(false); }
  }, [loadCounters]);
  const openBasket = useCallback((kind: BasketKind) => router.push(`/(tabs)/basket?basket=${kind}` as any), [router]);

  const switchTab = (t: LocalTabKey) => {
    if (t === tab) return;
    setTab(t);
    if (isReduceMotionOn()) return;
    pop.setValue(0.95);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }).start();
    infoFade.setValue(0);
    Animated.timing(infoFade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  };

  const q = query.trim().toLowerCase();
  const openTotal = useMemo(() => (counters || []).filter((s) => s.isOpen).length, [counters]);
  // Nothing open: the "Open now" switch has nothing to show, so it turns itself off.
  useEffect(() => { if (openOnly && counters && openTotal === 0) setOpenOnly(false); }, [openOnly, counters, openTotal]);
  const shown = useMemo(() => (counters || [])
    .filter((s) => !q || `${s.name} ${s.categoryLabel} ${s.location || ''} ${(s.tags || []).join(' ')}`.toLowerCase().includes(q))
    .filter((s) => !openOnly || s.isOpen)
    // Open counters first; the server's order stays inside each group.
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (Number(b.s.isOpen) - Number(a.s.isOpen)) || (a.i - b.i))
    .map(({ s }) => s), [counters, q, openOnly]);
  const campusName = counters?.find((s) => s.location)?.location || null;
  const txt = colors.text;
  const filtering = !!q || openOnly;
  const countLine = counters
    ? (filtering ? `${shown.length} of ${counters.length}` : `${counters.length} ${counters.length === 1 ? 'counter' : 'counters'}${counters.length ? ` · ${openTotal} open` : ''}`)
    : null;

  const tabBtn = (key: LocalTabKey, label: string, icon: IconName, count?: number) => {
    const on = tab === key;
    return (
      <Animated.View style={[{ flex: 1 }, on && { transform: [{ scale: pop }] }]}>
        <TouchableOpacity activeOpacity={0.85} onPress={() => switchTab(key)} accessibilityRole="tab" accessibilityState={{ selected: on }}
          accessibilityLabel={count ? `${label}, ${count} ${count === 1 ? 'counter' : 'counters'}` : label}
          style={[st.tab, on ? { backgroundColor: d.sel, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingVertical: 11 } : { backgroundColor: d.un, borderRadius: 14, marginBottom: 7, paddingVertical: 9 }]}>
          {on ? <FlareCorner side="left" size={key === 'campus' ? 14 : 12} fill={d.sel} bg={d.top} /> : null}
          {on ? <FlareCorner side="right" size={key === 'campus' ? 12 : 14} fill={d.sel} bg={d.top} /> : null}
          <View style={[st.tabIc, { backgroundColor: on ? d.acc : (isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.7)') }]}><Ionicons name={icon} size={13} color={on ? d.onAcc : d.dk} /></View>
          <Text style={[st.tabText, { color: d.dk, opacity: on ? 1 : 0.72 }]} numberOfLines={1}>{label}</Text>
          {count ? <View style={[st.tabCnt, { backgroundColor: on ? d.acc : (isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.7)') }]}><Text style={[st.tabCntText, { color: on ? d.onAcc : d.dk }]}>{count}</Text></View> : null}
        </TouchableOpacity>
      </Animated.View>
    );
  };

  const info: { t: string; icon: IconName }[] = view === 'campus'
    ? [{ t: 'Book ahead', icon: 'time-outline' }, { t: 'Pick up at the counter', icon: 'bag-handle-outline' }]
    : [{ t: 'Stalls deliver themselves', icon: 'bicycle-outline' }, { t: 'Pay cash to the stall', icon: 'cash-outline' }];

  return (
    <View style={[st.container, { backgroundColor: d.page }]}>
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingBottom: 190 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={d.acc} colors={[d.acc]} progressBackgroundColor={isDark ? colors.card : '#FFFFFF'} />}
      >
        <View style={[st.hero, { backgroundColor: d.top, paddingTop: topPad }]}>
          <View style={st.head}>
            <TabBackButton />
            <View style={st.headText}>
              <Text style={[st.title, { color: d.dk }]} accessibilityRole="header">Local</Text>
              {campusName ? (
                <View style={st.subLine} accessible accessibilityLabel={`Campus: ${campusName}`}>
                  <Ionicons name="location" size={12} color={d.acc} />
                  <Text style={[st.sub, { color: d.dk }]} numberOfLines={1}>{campusName}</Text>
                </View>
              ) : (
                <Text style={[st.sub, { color: d.dk }]} numberOfLines={1}>{campusOff ? 'Stalls near your campus' : 'Campus counters and stalls nearby'}</Text>
              )}
            </View>
            {campusOff ? null : <TouchableOpacity
              activeOpacity={0.8}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              style={[st.mine, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#FFFFFF', borderColor: isDark ? 'rgba(255,255,255,0.12)' : d.line }]}
              onPress={() => { if (requireSignIn('Sign in to see your bookings')) router.push('/campus-booking/bookings' as any); }}
              accessibilityRole="button"
              accessibilityLabel="Your bookings"
              accessibilityHint="Opens your In-Campus bookings"
            >
              <Ionicons name="receipt-outline" size={15} color={d.acc} />
              <Text style={[st.mineText, { color: txt }]}>Bookings</Text>
            </TouchableOpacity>}
          </View>
          {campusOff ? null : (
            <View style={st.tabs} accessibilityRole="tablist">
              {tabBtn('campus', 'In-Campus', 'business-outline', counters?.length || undefined)}
              {tabBtn('local', 'Local', 'storefront-outline')}
            </View>
          )}
          <View style={[st.panel, { backgroundColor: d.sel }, campusOff && { borderTopLeftRadius: 16, borderTopRightRadius: 16, marginTop: 12 }]}>
            {view === 'campus' ? (
              <View style={[st.search, { backgroundColor: isDark ? colors.card : '#FFFFFF', borderColor: searchFocused ? d.acc : (isDark ? d.edge : d.line) }]}>
                <Ionicons name="search" size={16} color={searchFocused ? d.acc : colors.textSecondary} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  placeholder="Search counters or categories"
                  placeholderTextColor={colors.textSecondary}
                  style={[st.searchInput, { color: txt }, WEB_NO_OUTLINE]}
                  returnKeyType="search"
                  autoCorrect={false}
                  autoCapitalize="none"
                  selectionColor={d.acc}
                  accessibilityLabel="Search counters"
                />
                {query ? (
                  <TouchableOpacity onPress={() => setQuery('')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Clear search">
                    <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}
            <Animated.View style={[st.info, { opacity: infoFade }]}>
              {info.map(({ t, icon }) => (
                <View key={t} style={st.infoItem}>
                  <Ionicons name={icon} size={12} color={d.acc} />
                  <Text style={[st.infoText, { color: d.dk }]}>{t}</Text>
                </View>
              ))}
            </Animated.View>
          </View>
        </View>

        {view === 'campus' ? (
          <View>
            <View style={st.sh}>
              <View style={st.shLeft}>
                <View style={[st.shBar, { backgroundColor: d.acc }]} />
                <View style={{ flexShrink: 1 }}>
                  <Text style={[st.shTitle, { color: txt }]} accessibilityRole="header">{q ? 'Matching counters' : 'All counters'}</Text>
                  {countLine ? <Text style={[st.shCount, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">{countLine}</Text> : null}
                </View>
              </View>
              {counters && openTotal > 0 ? (
                <TouchableOpacity
                  onPress={() => setOpenOnly((v) => !v)}
                  activeOpacity={0.85}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  style={[st.openChip, openOnly ? { backgroundColor: d.acc, borderColor: d.acc } : { backgroundColor: isDark ? colors.card : '#FFFFFF', borderColor: isDark ? d.edge : d.line }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: openOnly }}
                  accessibilityLabel={openOnly ? 'Open now filter on. Tap to show all counters' : `Show only open counters, ${openTotal} open`}
                >
                  {openOnly ? <Ionicons name="checkmark" size={13} color={d.onAcc} /> : <View style={[st.pillDot, { backgroundColor: d.acc }]} />}
                  <Text style={[st.openChipText, { color: openOnly ? d.onAcc : txt }]}>Open now</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {counterError && counters ? (
              // A refresh failed but the last list is still here: say so quietly instead of hiding the list.
              <View style={[st.stale, { backgroundColor: d.soft }]} accessibilityLiveRegion="polite">
                <Ionicons name="cloud-offline-outline" size={15} color={d.acc} />
                <Text style={[st.staleText, { color: txt }]} numberOfLines={2}>Couldn't refresh. Showing the last list.</Text>
                <TouchableOpacity onPress={retry} disabled={retrying} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Try again">
                  {retrying ? <ActivityIndicator size="small" color={d.acc} /> : <Text style={[st.staleAction, { color: d.acc }]}>Retry</Text>}
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={st.list}>
              {!counters && !counterError ? (
                <View accessibilityLabel="Loading counters" accessibilityRole="progressbar">
                  <View style={{ gap: 10 }}>
                    <CounterSkeleton />
                    <CounterSkeleton />
                    <CounterSkeleton />
                  </View>
                </View>
              ) : null}
              {counterError && !counters ? (
                <View style={[st.empty, { borderColor: isDark ? d.edge : d.line, backgroundColor: isDark ? colors.card : '#FFFFFF' }]}>
                  <View style={[st.emptyIc, { backgroundColor: d.soft }]}><Ionicons name="cloud-offline-outline" size={22} color={d.acc} /></View>
                  <Text style={[st.emptyTitle, { color: txt }]}>Couldn't load the counters</Text>
                  <Text style={[st.note, { color: colors.textSecondary }]}>Check your connection and try again.</Text>
                  <TouchableOpacity onPress={retry} disabled={retrying} activeOpacity={0.85} style={[st.emptyBtn, { backgroundColor: d.acc }]} accessibilityRole="button" accessibilityLabel="Try again" accessibilityState={{ busy: retrying }}>
                    {retrying ? <ActivityIndicator size="small" color={d.onAcc} /> : <Text style={[st.emptyBtnText, { color: d.onAcc }]}>Try again</Text>}
                  </TouchableOpacity>
                </View>
              ) : null}
              {counters && !shown.length ? (
                <View style={[st.empty, { borderColor: isDark ? d.edge : d.line, backgroundColor: isDark ? colors.card : '#FFFFFF' }]}>
                  <View style={[st.emptyIc, { backgroundColor: d.soft }]}><Ionicons name={filtering ? 'search-outline' : 'business-outline'} size={22} color={d.acc} /></View>
                  <Text style={[st.emptyTitle, { color: txt }]}>{q ? `No counter matches "${query.trim()}"` : openOnly ? 'No counter is open right now' : 'No counters yet'}</Text>
                  <Text style={[st.note, { color: colors.textSecondary }]}>{filtering ? 'Try another word, or see every counter.' : 'Campus counters show here as soon as they join.'}</Text>
                  {filtering ? (
                    <TouchableOpacity onPress={() => { setQuery(''); setOpenOnly(false); }} activeOpacity={0.85} style={[st.emptyBtnOutline, { borderColor: d.acc }]} accessibilityRole="button" accessibilityLabel="Show all counters">
                      <Text style={[st.emptyBtnText, { color: d.acc }]}>Show all counters</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
              {shown.map((s) => <CounterRow key={s.id} s={s} onPress={() => router.push(`/campus-booking/stall/${s.id}` as any)} />)}
            </View>
            {shown.length ? (
              <View style={st.foot}>
                <Ionicons name="shield-checkmark-outline" size={13} color={colors.textSecondary} />
                <Text style={[st.footText, { color: colors.textSecondary }]}>You pay the counter directly by UPI. ZenWe never holds the money.</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={{ paddingTop: 16 }}>
            <CampusBitesSection ref={stallsRef} restaurants={seed} variant="page" />
          </View>
        )}
      </Animated.ScrollView>
      <StatusBarScrim color={d.top} scrollY={scrollY} />

      <FloatingBasketBar isDark={isDark} txt={txt} onOpen={openBasket} focusedAt={focusedAt} />
      <FloatingBasketButton onPress={() => router.push('/(tabs)/basket' as any)} />
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  hero: { borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14 },
  headText: { flex: 1, minWidth: 0, marginLeft: 2 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4, lineHeight: 29 },
  subLine: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  sub: { flexShrink: 1, fontSize: 12, fontWeight: '600', opacity: 0.78 },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, ...(Platform.OS === 'web' ? {} : { elevation: 1 }) },
  mineText: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.1 },
  tabs: { flexDirection: 'row', gap: 12, paddingHorizontal: 14, alignItems: 'flex-end' },
  tab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8 },
  tabIc: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  tabText: { flexShrink: 1, fontSize: 13.5, fontWeight: '800', letterSpacing: 0.2 },
  tabCnt: { minWidth: 20, height: 18, paddingHorizontal: 6, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabCntText: { fontSize: 10.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  panel: { borderBottomLeftRadius: 28, borderBottomRightRadius: 28, paddingTop: 14, paddingBottom: 16 },
  search: { alignSelf: 'center', width: '90%', height: 46, borderRadius: 999, borderWidth: 1.2, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 16, marginBottom: 12 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '500', paddingVertical: 0 },
  info: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16, rowGap: 4, paddingHorizontal: 16 },
  infoItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  infoText: { fontSize: 11.5, fontWeight: '700', opacity: 0.86 },
  sh: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingTop: 22 },
  shLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  // ZenWe section title: the 4 px brand accent bar beside the heading (as on Home).
  shBar: { width: 4, height: 30, borderRadius: 2 },
  shTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  shCount: { fontSize: 12, fontWeight: '600', marginTop: 1, fontVariant: ['tabular-nums'] },
  openChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1 },
  openChipText: { fontSize: 12, fontWeight: '800' },
  stale: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 14, marginTop: 12, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14 },
  staleText: { flex: 1, fontSize: 12, fontWeight: '600' },
  staleAction: { fontSize: 12.5, fontWeight: '800' },
  list: { paddingHorizontal: 14, paddingTop: 12, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 12, borderWidth: 1 },
  rowBody: { flex: 1, minWidth: 0 },
  rowImgWrap: { alignSelf: 'center' },
  rowImgFrame: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  dim: { opacity: 0.72 },
  rowLogo: { position: 'absolute', right: -6, bottom: -6, width: 30, height: 30, borderRadius: 9, borderWidth: 2, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  rowName: { flexShrink: 1, fontSize: 15.5, fontWeight: '800', letterSpacing: -0.1, lineHeight: 19 },
  rate: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  rateText: { fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rowMeta: { fontSize: 12, fontWeight: '500', marginTop: 3, lineHeight: 16 },
  placeLine: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  placeText: { flexShrink: 1, marginTop: 0 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '800' },
  reason: { fontSize: 11.5, fontWeight: '500', fontStyle: 'italic', marginTop: 6, lineHeight: 15 },
  chev: { marginLeft: -2 },
  skelImg: { width: IMG_H, height: IMG_H, borderRadius: 14 },
  skelLine: { height: 10, borderRadius: 5 },
  note: { fontSize: 12.5, textAlign: 'center', lineHeight: 18 },
  empty: { borderWidth: 1, borderRadius: 20, paddingVertical: 24, paddingHorizontal: 20, alignItems: 'center', gap: 4 },
  emptyIc: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '800', textAlign: 'center' },
  emptyBtn: { marginTop: 12, minWidth: 128, height: 40, paddingHorizontal: 18, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  emptyBtnOutline: { marginTop: 12, height: 40, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1.2, alignItems: 'center', justifyContent: 'center' },
  emptyBtnText: { fontSize: 13, fontWeight: '800' },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 24, paddingTop: 18 },
  footText: { flexShrink: 1, fontSize: 11.5, fontWeight: '500', textAlign: 'center', lineHeight: 16 },
});
