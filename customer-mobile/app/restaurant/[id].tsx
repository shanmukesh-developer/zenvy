import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
  Alert,
  RefreshControl,
  TextInput,
  Pressable,
  Modal,
  Animated,
  StatusBar,
} from 'react-native';
import ActivityIndicator from '../../components/ZenLoader'; // ZenWe loader (bowl + steam) in place of the circular spinner
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SHADOWS, surfaceLift } from '../../constants/theme';
import { useDietLight } from '../../components/local/dietLightTheme';
import { mixHex } from '../../utils/themeNow';
import { API_URL } from '../../constants/api';
import { apiFetch } from '../../utils/auth';
import NightClosureBanner from '../../components/NightClosureBanner';
import NoticeCard from '../../components/NoticeCard';
import { useCartActions, useCartState, MAX_ITEM_QTY, basketKindOf, BasketKind } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import FssaiLine from '../../components/FssaiLine';
import { useDietary } from '../../context/DietaryContext';
import CustomizeDrawer, { isCustomizable } from '../../components/CustomizeDrawer';
import { fromPrice, productOptions, useAskOptions } from '../../components/ProductOptions';
import FormattedDescription, { firstParagraph, isStructured, plainDescription } from '../../components/FormattedDescription';
import { saveRecentlyViewed } from '../../components/RecentlyViewed';
import DopaminePressable, { CartPressable, ActionPressable, CardPressable } from '../../components/DopaminePressable';
import { StaggeredSection, FloatingPulse } from '../../components/AnimatedSection';
import SafeImage from '../../components/SafeImage';
import { isLocalVendor as isLocalVendorStore, vendorCallNumber, callVendor } from '../../utils/localVendor';
import { useLiveSync, affectsStore } from '../../utils/useLiveSync';
import { peekCache, readCache, writeCache, peekCachedRestaurant } from '../../utils/swrCache';
import { Ionicons } from '@expo/vector-icons';
import { formatINR, plural } from '../../utils/format';
import { storeEtaText } from '../../utils/storeEta';
import { isNewStore } from '../../utils/storeBadge';
import { getLocalFavorites, toggleFavoriteStore, isFavoriteIn } from '../../utils/favorites';
import { useTopInset } from '../../utils/useTopInset';
import { isReduceMotionOn } from '../../utils/reduceMotion';
import { PopOnChange, PopIn, SlideUpIn } from '../../components/ZenMotion';
import { goHome } from '../../utils/goHome';
import StatusBarScrim from '../../components/StatusBarScrim';
import SymbolIcon from '../../components/SymbolIcon';
import CartDropTarget from '../../components/CartDropTarget';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Booking-only service stores (backend utils/vendorTypes.js) and the shelf that books them.
const SERVICE_CATEGORY_BY_VENDOR: Record<string, string> = { REPAIRS: 'repairs', PRINT: 'print', LAUNDRY: 'laundry', TAILORING: 'tailoring' };
// Store types that don't sell food: no veg / non-veg mark and no food placeholder (same list as products/[id].tsx).
const NON_FOOD_TYPES = ['ELECTRONICS', 'HOME_ESSENTIALS', 'STATIONERY', 'STATIONARY', 'TOYS', 'SEEDS', 'RENTALS', 'RENTAL', 'REPAIRS', 'PRINT', 'LAUNDRY', 'TAILORING', 'PHARMACY'];
const isFoodVendorType = (vendorType: unknown) => !NON_FOOD_TYPES.includes(String(vendorType || '').toUpperCase());
// Diet filter names as people read them (the stored modes include 'eggarian' / 'nonveg').
const DIET_MODE_LABELS: Record<string, string> = { veg: 'Veg', egg: 'Egg', eggarian: 'Egg', 'non-veg': 'Non-veg', nonveg: 'Non-veg', all: 'allergy' };

const formatOpensAt = (hhmm?: string | null) => {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
};

const parseJson = (v: any) => {
  if (!v) return null;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return null; }
};

const seedRestaurant = (id: string): any => {
  if (!UUID_RE.test(id)) return null;
  const hit = peekCache<any>(`restaurant:${id}`) || peekCachedRestaurant(id);
  if (!hit || SERVICE_CATEGORY_BY_VENDOR[String(hit.vendorType || '').toUpperCase()]) return null;
  return { ...hit, menu: Array.isArray(hit.menu) ? hit.menu.filter(Boolean) : [] };
};

const isVegItem = (item: any) =>
  item?.isVegetarian === true || String(item?.isVegetarian).toLowerCase() === 'true' || Number(item?.isVegetarian) === 1;

/** veg / egg / non-veg of a menu item for the shop filters: the admin's food type first, else the veg flag. */
const dietKindOf = (item: any): 'veg' | 'egg' | 'nonveg' => {
  const d = String(item?.dietType || '').toLowerCase().replace(/[^a-z]/g, '');
  if (d === 'egg') return 'egg';
  if (d === 'veg') return 'veg';
  if (d === 'nonveg' || d === 'nonvegetarian') return 'nonveg';
  return isVegItem(item) ? 'veg' : 'nonveg';
};
type ShopFilterKey = 'all' | 'veg' | 'nonveg' | 'egg' | 'under99' | 'bestseller';
const SHOP_FILTERS: { key: Exclude<ShopFilterKey, 'all'>; label: string; icon: keyof typeof Ionicons.glyphMap; tint: string }[] = [
  { key: 'veg', label: 'Veg', icon: 'leaf-outline', tint: '#16A34A' },
  { key: 'nonveg', label: 'Non-veg', icon: 'restaurant-outline', tint: '#DC2626' },
  { key: 'egg', label: 'Egg', icon: 'egg-outline', tint: '#D97706' },
  { key: 'under99', label: 'Under ₹99', icon: 'cash-outline', tint: '#EF4F5F' },
  // SECRET EXPERIMENT (4 Dec): Swiggy-style Bestseller chip, from the tags the store/admin set
  { key: 'bestseller', label: 'Bestseller', icon: 'star', tint: '#EF4F5F' },
];
const isBestseller = (item: any) => Array.isArray(item?.tags) && item.tags.some((t: any) => /best\s*-?\s*sell/i.test(String(t || '')));
const inShopFilter = (item: any, key: ShopFilterKey) => {
  if (key === 'all') return true;
  if (key === 'under99') { const n = Number(item?.price); return n > 0 && n < 99; }
  if (key === 'bestseller') return isBestseller(item);
  return dietKindOf(item) === key;
};

/** One dish's ADD button / − qty + stepper: reads the basket itself so only this control re-renders on a change. */
const MenuAddControl = React.memo(function MenuAddControl({ itemId, soldOut, customizable, isAdded, blocked, closed, eliteLocked, tint, onAdd }: {
  itemId: string; soldOut: boolean; customizable: boolean; isAdded: boolean; blocked: boolean; closed: boolean; eliteLocked: boolean; tint: string; onAdd: () => void;
}) {
  const { cart } = useCartState();
  const { updateQuantity } = useCartActions();
  const { isDark: dark } = useTheme();
  // Solid soft tint of the store's accent (no see-through fill under the card shadow on Android).
  const tintSoft = /^#[0-9a-f]{6}$/i.test(tint) ? mixHex(tint, dark ? '#000000' : '#FFFFFF', dark ? 0.8 : 0.92) : '#FFF5F6';
  const qtyInCart = cart.reduce((acc, c) => (String(c.id) === itemId ? acc + c.quantity : acc), 0);
  const plainLine = cart.find((c) => c.cartKey === itemId);
  return (
    <>
    {soldOut ? (
      <View style={[st.menuAddBtn, { backgroundColor: '#E5E7EB', borderColor: '#9CA3AF' }]}>
        <Text style={[st.menuAddBtnText, { color: '#6B7280' }]}>Sold out</Text>
      </View>
    ) : plainLine && !customizable ? (
      <PopIn><View style={[st.stepperWrap, { backgroundColor: tint, borderColor: tint }]}>
        <TouchableOpacity
          style={st.stepperActionBtn}
          onPress={() => updateQuantity(plainLine.cartKey, plainLine.quantity - 1)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Remove one. ${plainLine.quantity} in basket`}
        >
          <SymbolIcon name="remove" style={st.stepperActionText} />
        </TouchableOpacity>
        <Text style={st.stepperCountText}>{plainLine.quantity}</Text>
        <TouchableOpacity
          style={st.stepperActionBtn}
          onPress={() => updateQuantity(plainLine.cartKey, plainLine.quantity + 1)}
          disabled={plainLine.quantity >= MAX_ITEM_QTY}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Add one more. ${plainLine.quantity} in basket`}
        >
          <SymbolIcon name="add" style={[st.stepperActionText, plainLine.quantity >= MAX_ITEM_QTY && { opacity: 0.4 }]} />
        </TouchableOpacity>
      </View></PopIn>
    ) : (
      <CartPressable
        style={[
          st.menuAddBtn,
          isAdded
            ? { backgroundColor: tint, borderColor: tint }
            : { backgroundColor: tintSoft, borderColor: tint },
          blocked && { backgroundColor: '#F3F4F6', borderColor: '#9CA3AF' },
        ]}
        onPress={onAdd}
        sound="addToCart"
      >
        <Text style={[
          st.menuAddBtnText,
          isAdded ? { color: '#fff' } : { color: tint },
          blocked && { color: '#6B7280' },
        ]}>
          {isAdded ? 'Added' : closed ? 'Closed' : eliteLocked ? 'Elite' : customizable && qtyInCart > 0 ? `Add (${qtyInCart})` : 'Add'}
        </Text>
      </CartPressable>
    )}
    </>
  );
});

/** "View basket" bar: the only part of the page that reads the basket totals. */
const RestaurantFloatingCart = React.memo(function RestaurantFloatingCart({ tint, kind, onOpen }: { tint: string; kind: BasketKind; onOpen: (kind: BasketKind) => void }) {
  // This store's basket only (the other two baskets have their own checkouts).
  const { basketCounts, basketTotals } = useCartState();
  const totalItems = basketCounts[kind];
  const totalPrice = basketTotals[kind];
  if (!(totalItems > 0)) return null;
  return (
    <FloatingPulse color={tint} style={st.floatingCartContainer}>
      <SlideUpIn distance={60}>
      {/* The add-to-cart photo lands here (components/CartDropTarget). */}
      <CartDropTarget priority={2} style={{ width: '100%' }}>
      <DopaminePressable
        style={[st.floatingCart, { backgroundColor: tint, shadowColor: tint, width: '100%' }]}
        onPress={() => onOpen(kind)}
        accessibilityRole="button"
        accessibilityLabel={`View basket, ${plural(totalItems, 'item')}, item total ${formatINR(totalPrice)}`}
        sound="success"
        activeScale={0.95}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'space-between', paddingHorizontal: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={st.badgeContainer}><Text style={st.badgeText}>{totalItems}</Text></View>
            <View>
              <Text style={[st.floatingCartText, { color: '#fff' }]}>{plural(totalItems, 'item')} added</Text>
              <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '700', marginTop: 1 }}>Item total {formatINR(totalPrice)}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Text style={[st.proceedText, { color: '#fff' }]}>View basket</Text><SymbolIcon name="chevron-forward" style={[st.proceedText, { color: '#fff' }]} scale={1} /></View>
          </View>
        </View>
      </DopaminePressable>
      </CartDropTarget>
      </SlideUpIn>
    </FloatingPulse>
  );
});

/** Loading placeholder shaped like the menu page; a soft pulse (still when the phone asks for reduced motion). */
function MenuSkeleton({ isDark, page }: { isDark: boolean; page: string }) {
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    if (isReduceMotionOn()) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(pulse, { toValue: 0.55, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const block = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
  const card = isDark ? '#141417' : '#FFFFFF';
  const B = ({ w, h, r = 8, style }: { w: any; h: number; r?: number; style?: any }) => <View style={[{ width: w, height: h, borderRadius: r, backgroundColor: block }, style]} />;
  return (
    <View style={[st.container, { backgroundColor: page }]} accessibilityLabel="Loading menu" accessibilityRole="progressbar">
      <Animated.View style={{ opacity: pulse }}>
        <B w="100%" h={230} r={0} />
        <View style={[st.skCard, { backgroundColor: card }]}>
          <B w={86} h={22} r={11} />
          <B w="62%" h={22} style={{ marginTop: 12 }} />
          <B w="44%" h={13} style={{ marginTop: 10 }} />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}><B w={110} h={24} r={12} /><B w={150} h={24} r={12} /></View>
        </View>
        <B w="92%" h={42} r={14} style={{ alignSelf: 'center', marginTop: 14 }} />
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginTop: 12 }}><B w={78} h={36} r={18} /><B w={104} h={36} r={18} /><B w={84} h={36} r={18} /></View>
        <B w={150} h={20} style={{ marginLeft: 16, marginTop: 22 }} />
        <View style={st.skGrid}>
          {[0, 1, 2, 3].map((k) => (
            <View key={k} style={{ width: '48.2%', marginBottom: 18 }}>
              <B w="100%" h={150} r={20} />
              <B w="80%" h={14} style={{ marginTop: 10 }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}><B w={52} h={16} /><B w={66} h={28} r={12} /></View>
            </View>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

export default function RestaurantDetail() {
  // Real status-bar inset, never less than the old fixed padding (utils/useTopInset)
  const topPad = useTopInset();
  const params = useLocalSearchParams<{ id: string | string[] }>();
  const id = String((Array.isArray(params.id) ? params.id[0] : params.id) || '').trim();
  const router = useRouter();
  // Actions only: basket changes re-render just the ADD controls and the floating bar below, not the whole menu.
  const { addToCart } = useCartActions();
  const askOptions = useAskOptions();
  const { user } = useAuth();
  const { isDark, colors } = useTheme();
  const { dietMode, setDietMode, isItemAllowed } = useDietary();
  // Owner, 10 Nov 2026: the store page wears the diet accent (red Non-veg / green Veg); in dark a deeper step so
  // white text on it stays readable. A partner's own brand accent (brandTheme) still wins.
  const diet = useDietLight();
  const dFill = diet.isDark ? mixHex(diet.acc, '#000000', 0.3) : diet.acc;

  // Instant first paint: this store's last good response, or its entry in the cached home list
  // (which carries the menu). The network refresh below replaces it a moment later.
  const [restaurant, setRestaurant] = useState<any>(() => seedRestaurant(id));
  const [loading, setLoading] = useState(() => !seedRestaurant(id));
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<{ notFound: boolean; message: string } | null>(null);
  const [activeCategory, setActiveCategory] = useState('All');
  // In-store search: filters the loaded menu by dish name, category or tag (all categories at once)
  const [menuSearch, setMenuSearch] = useState('');
  // Veg / Non-veg / Egg / Under ₹99 chips under the search (only the ones that split this menu).
  const [shopFilter, setShopFilter] = useState<ShopFilterKey>('all');
  const [foldedCats, setFoldedCats] = useState<string[]>([]);
  // SECRET EXPERIMENT (4 Dec): Swiggy-style floating "Menu" button that jumps to a section
  const [menuSheet, setMenuSheet] = useState(false);
  // SECRET EXPERIMENT (4 Dec): the store card's offer line rotates between the store's REAL offers (1/2, 2/2)
  const [offerIdx, setOfferIdx] = useState(0);
  const offerSlide = useRef(new Animated.Value(0)).current;
  const offerCountRef = useRef(0);
  useEffect(() => {
    const id = setInterval(() => {
      if (offerCountRef.current < 2) return;
      if (isReduceMotionOn()) { setOfferIdx((i) => i + 1); return; }
      Animated.timing(offerSlide, { toValue: -1, duration: 200, useNativeDriver: true }).start(() => {
        setOfferIdx((i) => i + 1);
        offerSlide.setValue(1);
        Animated.timing(offerSlide, { toValue: 0, duration: 260, useNativeDriver: true }).start();
      });
    }, 3500);
    return () => clearInterval(id);
  }, [offerSlide]);
  const scrollRef = useRef<ScrollView>(null);
  const menuBlockY = useRef(0);
  const secY = useRef<Record<string, number>>({});
  // SECRET EXPERIMENT (4 Dec): the compact top bar names the section you are scrolling through
  const secLabels = useRef<Record<string, string>>({});
  const [curSec, setCurSec] = useState('');
  const searchY = useRef(0);
  const searchRef = useRef<TextInput>(null);
  // The MENU button steps aside while the list scrolls (it sits over the right column's Add buttons) and
  // comes back 0.6 s after scrolling stops.
  const menuBtnFade = useRef(new Animated.Value(1)).current;
  const menuBtnHidden = useRef(false);
  const menuBtnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [descOpen, setDescOpen] = useState(false);
  // Long menus (a mart can list hundreds of items) mount 20 at a time; more mount as the user nears
  // the end of the list. A category or search change starts again at 20.
  const MENU_PAGE = 20;
  const [menuLimit, setMenuLimit] = useState(MENU_PAGE);
  useEffect(() => { setMenuLimit(MENU_PAGE); }, [activeCategory, menuSearch, shopFilter, id]);
  const growingMenu = useRef(false);
  // Past the hero photo, the menu scrolls under the clock: show the status-bar strip then (components/StatusBarScrim).
  const [pastHero, setPastHero] = useState(false);
  // While the dimmed hero photo is under the clock, the clock and icons are light (they were dark and invisible on dark
  // photos: phone test 6 Dec 2026). Past the hero, StatusBarScrim picks the style for its backdrop. Set again a moment
  // later because the root layout's own status-bar effect runs after the screen's.
  const heroShown = !!restaurant; // no hero yet while the page loads
  useFocusEffect(useCallback(() => {
    if (pastHero || !heroShown) return undefined;
    StatusBar.setBarStyle('light-content', true);
    const t = setTimeout(() => StatusBar.setBarStyle('light-content', true), 120);
    return () => { clearTimeout(t); StatusBar.setBarStyle(isDark ? 'light-content' : 'dark-content', true); };
  }, [pastHero, isDark, heroShown]));
  const onMenuScroll = useCallback((e: any) => {
    const ne = e?.nativeEvent || {};
    const past = (ne.contentOffset?.y || 0) > 200 - topPad;
    setPastHero((was) => (was === past ? was : past));
    {
      const y = (ne.contentOffset?.y || 0) + 140;
      let best = '';
      let bestY = -1;
      for (const [k, sy] of Object.entries(secY.current)) {
        const top = menuBlockY.current + sy;
        if (top <= y && top > bestY) { bestY = top; best = secLabels.current[k] || ''; }
      }
      setCurSec((was) => (was === best ? was : best));
    }
    if (!menuBtnHidden.current) {
      menuBtnHidden.current = true;
      Animated.timing(menuBtnFade, { toValue: 0, duration: 140, useNativeDriver: true }).start();
    }
    if (menuBtnTimer.current) clearTimeout(menuBtnTimer.current);
    menuBtnTimer.current = setTimeout(() => {
      menuBtnHidden.current = false;
      Animated.timing(menuBtnFade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    }, 600);
    const nearEnd = (ne.contentOffset?.y || 0) + (ne.layoutMeasurement?.height || 0) > (ne.contentSize?.height || 0) - 900;
    if (nearEnd && !growingMenu.current) {
      growingMenu.current = true;
      setMenuLimit((n) => n + MENU_PAGE);
      setTimeout(() => { growingMenu.current = false; }, 250);
    }
  }, [topPad, menuBtnFade]);
  useEffect(() => () => { if (menuBtnTimer.current) clearTimeout(menuBtnTimer.current); }, []);
  const [isFavorite, setIsFavorite] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [customizingItem, setCustomizingItem] = useState<any>(null);
  const openBasket = useCallback((kind: BasketKind) => router.push(`/(tabs)/basket?basket=${kind}` as any), [router]);

  const addedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => () => {
    mountedRef.current = false;
    if (addedTimer.current) clearTimeout(addedTimer.current);
  }, []);

  const isUserElite = !!(user as any)?.isElite;
  const restaurantRef = useRef<any>(restaurant);
  restaurantRef.current = restaurant;

  const loadRestaurant = useCallback(async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
    if (!UUID_RE.test(id)) {
      setRestaurant(null);
      setLoadError({ notFound: true, message: "We couldn't find this store. It may have moved or closed." });
      setLoading(false);
      return;
    }
    if (mode === 'initial') {
      let seeded = !!restaurantRef.current;
      if (!seeded) {
        const cached = await readCache<any>(`restaurant:${id}`);
        if (cached?.data && mountedRef.current) {
          setRestaurant(cached.data);
          seeded = true;
        }
      }
      // With something on screen the refresh runs silently (no spinner); errors keep the cached menu
      if (seeded) mode = 'silent';
      else setLoading(true);
    }
    // apiFetch rides out a server cold start (retries with the "waking up" banner) and has its own timeout.
    try {
      const res = await apiFetch(`/api/users/restaurants/${id}`);
      const data = await res.json().catch(() => null);
      if (!mountedRef.current) return;
      if (res.ok && data && (data.id || data._id)) {
        // Laundry / print / repairs / tailoring are booked (pickup slot, room, price estimate), not
        // ordered like food: open the booking shelf instead of a menu with ADD buttons.
        const serviceCategory = SERVICE_CATEGORY_BY_VENDOR[String(data.vendorType || '').toUpperCase()];
        if (serviceCategory) {
          router.replace(`/category/${serviceCategory}` as any);
          return;
        }
        const fresh = { ...data, menu: Array.isArray(data.menu) ? data.menu.filter(Boolean) : [] };
        setRestaurant(fresh);
        writeCache(`restaurant:${id}`, fresh);
        setLoadError(null);
        saveRecentlyViewed({
          id: data._id || data.id,
          name: data.name,
          image: data.imageUrl || data.image || '',
          type: 'restaurant'
        });
      } else if (res.status === 404) {
        setRestaurant(null);
        setLoadError({ notFound: true, message: "We couldn't find this store. It may have moved or closed." });
      } else if (mode !== 'silent') {
        setLoadError({ notFound: false, message: 'We could not load this menu right now. Please try again.' });
      }
    } catch {
      if (mountedRef.current && mode !== 'silent') {
        setLoadError({ notFound: false, message: "Can't reach ZenWe right now. Check your internet and try again." });
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [id, router]);

  useEffect(() => {
    loadRestaurant('initial');
  }, [loadRestaurant]);

  // Live sync: menu price / stock / store status edits for THIS store refresh the menu in place
  // (no spinner; the ScrollView keeps its position because the tree stays mounted).
  useLiveSync({
    types: ['store', 'product'],
    onChange: (events) => { if (affectsStore(events, id)) loadRestaurant('silent'); },
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const favs = await getLocalFavorites();
        if (!cancelled) setIsFavorite(isFavoriteIn(favs, id));
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [id]);

  const fullMenu: any[] = useMemo(() => (Array.isArray(restaurant?.menu) ? restaurant.menu : []), [restaurant]);
  const menu = useMemo(() => fullMenu.filter((item: any) => isItemAllowed(item)), [fullMenu, isItemAllowed]);
  const hiddenByDiet = fullMenu.length - menu.length;
  // A chip is offered only when it splits the menu (an all-veg menu shows no Veg / Non-veg pair).
  const shopChips = useMemo(() => {
    const kinds = new Set(menu.map(dietKindOf));
    const cheap = menu.filter((m: any) => inShopFilter(m, 'under99')).length;
    const best = menu.filter(isBestseller).length;
    return SHOP_FILTERS.filter((f) => (f.key === 'under99'
      ? cheap > 0 && cheap < menu.length
      : f.key === 'bestseller' ? best > 0 && best < menu.length
      : kinds.size > 1 && kinds.has(f.key as 'veg' | 'nonveg' | 'egg')));
  }, [menu]);
  useEffect(() => {
    if (shopFilter !== 'all' && !shopChips.some((f) => f.key === shopFilter)) setShopFilter('all');
  }, [shopChips, shopFilter]);
  const shopFilterLabel = shopFilter === 'all' ? '' : (SHOP_FILTERS.find((f) => f.key === shopFilter)?.label || '');

  // Pills come from the dishes' own categories, so every pill has dishes behind it
  const categories = useMemo(() => {
    const seen: string[] = [];
    menu.forEach((m: any) => {
      const c = String(m?.category || '').trim();
      if (c && !seen.some((x) => x.toLowerCase() === c.toLowerCase())) seen.push(c);
    });
    return ['All', ...seen];
  }, [menu]);

  useEffect(() => {
    if (!categories.some((c) => c === activeCategory)) setActiveCategory('All');
  }, [categories, activeCategory]);

  if (loading) {
    return (
      // SECRET EXPERIMENT (4 Dec): a skeleton shaped like the real page (photo, store card, search, diet pills, dish grid)
      <MenuSkeleton isDark={isDark} page={isDark ? '#08090C' : diet.pageDeep} />
    );
  }

  if (!restaurant) {
    const notFound = !!loadError?.notFound;
    return (
      <View style={[st.container, { backgroundColor: isDark ? '#08090C' : diet.pageDeep, paddingTop: topPad, paddingHorizontal: 20 }]}>
        <TouchableOpacity
          style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#E5E7EB', alignItems: 'center', justifyContent: 'center', marginBottom: 30 }}
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as any))}
        >
          <Ionicons name="arrow-back" size={20} color={isDark ? '#FFF' : '#000'} />
        </TouchableOpacity>
        <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 40, paddingHorizontal: 20, borderRadius: 24, backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#FFFFFF', borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#E5E7EB', ...SHADOWS.card }}>
          <Ionicons name={notFound ? 'storefront-outline' : 'cloud-offline-outline'} size={48} color={isDark ? 'rgba(255,255,255,0.6)' : COLORS.textSecondary} style={{ marginBottom: 16 }} />
          <Text style={{ fontSize: 18, fontWeight: '900', color: isDark ? '#FFF' : COLORS.textDark, letterSpacing: 0.2, textAlign: 'center', marginBottom: 8 }}>
            {notFound ? 'Store not found' : "Couldn't load the menu"}
          </Text>
          <Text style={{ fontSize: 12, color: isDark ? 'rgba(255,255,255,0.6)' : COLORS.textSecondary, textAlign: 'center', lineHeight: 18, marginBottom: 24 }}>
            {loadError?.message || 'Please try again.'}
          </Text>
          {!notFound && (
            <TouchableOpacity
              style={{ backgroundColor: dFill, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 16, marginBottom: 12, ...SHADOWS.redGlow, shadowColor: dFill }}
              onPress={() => loadRestaurant('initial')}
            >
              <Text style={{ color: '#FFF', fontSize: 13, fontWeight: '900' }}>Try again</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={{ paddingHorizontal: 24, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: diet.acc }}
            onPress={() => goHome(router)}
          >
            <Text style={{ color: diet.acc, fontSize: 13, fontWeight: '900' }}>Back to Home</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Partner branding set by the admin (Restaurant.brandTheme)
  const brand = parseJson(restaurant.brandTheme);
  const accent = brand ? (brand.accentColor || dFill) : dFill;
  const txt = brand ? (brand.fontColor || '#fff') : colors.text;
  const txtSec = brand ? (brand.fontColor ? brand.fontColor + 'B0' : colors.textSecondary) : colors.textSecondary;
  const cardBg = brand ? 'rgba(0,0,0,0.6)' : colors.card;
  const border = brand ? 'rgba(255,255,255,0.05)' : (isDark ? COLORS.borderDark : COLORS.borderLight);
  // Notes, the stall tag and the call button: quiet neutrals in the page's own colours (a brand store's too).
  const pageDark = !!brand || isDark;
  const notePalette = { bg: cardBg, border, text: txt, sub: txtSec, dark: pageDark };
  const quietFill = pageDark ? 'rgba(255,255,255,0.08)' : '#F1F2F5';
  const quietEdge = pageDark ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.16)';

  const ratingNum = Number(restaurant.rating);
  const hasRating = Number.isFinite(ratingNum) && ratingNum > 0;
  // CampusBites stalls are ordered here (basket -> COD to the stall); the stall delivers itself, no rider.
  const isLocalVendor = isLocalVendorStore(restaurant);
  const isFoodStore = isFoodVendorType(restaurant.vendorType);
  const vendorCall = isLocalVendor ? vendorCallNumber(restaurant) : null;
  const stallOffline = isLocalVendor && restaurant.isOffline === true;
  // Measured from real deliveries only (utils/storeEta): seed times never show as fact
  const deliveryTimeText = isLocalVendor ? null : storeEtaText(restaurant);
  const heroImg = restaurant.imageUrl || restaurant.image || null;
  const isOpen = restaurant.isOpen !== false;
  // Delivery slots (server takesSlotOrders): a store closed right now still takes orders for its next slot.
  const takesSlotOrders = !isOpen && restaurant.takesSlotOrders === true;
  const orderable = isOpen || takesSlotOrders;
  const opensAtText = formatOpensAt(restaurant.opensAt);
  const closedText = restaurant.closedReason || (opensAtText ? `Closed now — opens at ${opensAtText}` : 'Closed right now');

  async function toggleFavorite() {
    try {
      // Local list + account sync (utils/favorites); Home's hearts update through its listener
      const favs = await toggleFavoriteStore(id, !!user);
      setIsFavorite(isFavoriteIn(favs, id));
    } catch {}
  }

  const flashAdded = (itemId: string) => {
    setAddedId(itemId);
    if (addedTimer.current) clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => { if (mountedRef.current) setAddedId(null); }, 800);
  };

  const blockedReason = (item: any): string | null => {
    if (!orderable) return closedText;
    if (stallOffline) return `${restaurant.name} is not taking orders on ZenWe right now.`;
    if (item.isAvailable === false) return `${item.name} is sold out right now.`;
    if (item.isEliteOnly && !isUserElite) return `${item.name} is for ZenWe Elite members.`;
    return null;
  };

  const handleAddToCart = (item: any) => {
    const reason = blockedReason(item);
    if (reason) {
      Alert.alert('Not available', reason);
      return;
    }
    // Admin-set choices (weights with their own prices, flavours, types): asked in the options sheet.
    const groups = productOptions(item);
    if (groups.length) {
      askOptions({ name: item.name, price: Number(item.price) || 0, image: item.image || item.imageUrl || null, groups }).then((r) => {
        if (!r) return;
        const itemId = String(item.id || item._id);
        const added = addToCart({
          id: itemId,
          name: item.name,
          price: r.unitPrice,
          basePrice: Number(item.price) || 0,
          image: item.image || item.imageUrl || '',
          restaurantId: String(restaurant.id || restaurant._id || id),
          restaurantName: restaurant.name,
          customizations: r.customizations as any,
          vendorType: restaurant.vendorType || undefined,
          ...(isLocalVendor ? { isStall: true } : {}),
        });
        if (added) flashAdded(itemId);
      });
      return;
    }
    if (isCustomizable(item)) {
      setCustomizingItem(item);
      return;
    }
    const itemId = String(item.id || item._id);
    const added = addToCart({
      id: itemId,
      name: item.name,
      price: Number(item.price) || 0,
      basePrice: Number(item.price) || 0,
      originalPrice: Number(item.originalPrice) > Number(item.price) ? Number(item.originalPrice) : null,
      image: item.image || item.imageUrl || '',
      restaurantId: String(restaurant.id || restaurant._id || id),
      restaurantName: restaurant.name,
      vendorType: restaurant.vendorType || undefined,
      ...(isLocalVendor ? { isStall: true } : {}),
    });
    if (added) flashAdded(itemId);
  };

  const handleCustomizeConfirm = (customizations: any, finalPrice: number) => {
    const item = customizingItem;
    if (!item) return;
    const itemId = String(item.id || item._id);
    const added = addToCart({
      id: itemId,
      name: item.name,
      price: finalPrice,
      basePrice: Number(item.price) || 0,
      image: item.image || item.imageUrl || '',
      restaurantId: String(restaurant.id || restaurant._id || id),
      restaurantName: restaurant.name,
      customizations,
      vendorType: restaurant.vendorType || undefined,
      ...(isLocalVendor ? { isStall: true } : {}),
    });
    setCustomizingItem(null);
    if (added) flashAdded(itemId);
  };

  const menuQ = menuSearch.trim().toLowerCase().replace(/\s+/g, ' ');
  const filteredMenu = menu.filter((item: any) => {
    if (!inShopFilter(item, shopFilter)) return false;
    if (menuQ) {
      const tags = Array.isArray(item.tags) ? item.tags.join(' ') : '';
      const hay = `${item.name || ''} ${item.category || ''} ${tags}`.toLowerCase();
      return menuQ.split(' ').every((w) => hay.includes(w));
    }
    if (activeCategory === 'All') return true;
    return String(item.category || '').trim().toLowerCase() === activeCategory.toLowerCase();
  });

  // SECRET EXPERIMENT (4 Dec): sections for the grid and the Menu sheet ("All", no search, 2+ categories)
  const grouped = activeCategory === 'All' && !menuQ && categories.length > 2;
  const menuGroups: { key: string; label: string; items: any[] }[] = (() => {
    if (!grouped) return [];
    const order = categories.slice(1).map((c) => c.toLowerCase());
    const keyOf = (m: any) => String(m?.category || '').trim().toLowerCase();
    const g = order.map((k) => ({ key: k, label: categories.find((c) => c.toLowerCase() === k) || k, items: filteredMenu.filter((m: any) => keyOf(m) === k) }));
    const rest = filteredMenu.filter((m: any) => !order.includes(keyOf(m)));
    if (rest.length) g.push({ key: '__other', label: 'More', items: rest });
    // SECRET EXPERIMENT (4 Dec, idea 11): Swiggy-style "Recommended" first, from the store's own tags or real discounts
    const recTag = (m: any) => Array.isArray(m?.tags) && m.tags.some((t: any) => /best\s*-?\s*sell|recommend|popular|must\s*try|signature|chef/i.test(String(t || '')));
    const recOff = (m: any) => { const pp = Number(m?.price), o = Number(m?.originalPrice); return o > pp && pp > 0 && (1 - pp / o) >= 0.1; };
    const rec = filteredMenu.filter((m: any) => (m.image || m.imageUrl) && (recTag(m) || recOff(m))).slice(0, 8);
    if (rec.length >= 2) g.unshift({ key: '__rec', label: 'ZenWe picks', items: rec });
    return g.filter((x) => x.items.length > 0);
  })();
  const jumpToSection = (key: string) => {
    setMenuSheet(false);
    setFoldedCats((f) => f.filter((x) => x !== key));
    setMenuLimit(filteredMenu.length);
    setTimeout(() => {
      const y = menuBlockY.current + (secY.current[key] ?? 0);
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 70), animated: true });
    }, 280);
  };
  // Real discounts on this menu (price below the marked original price), for the offer strip
  const dealCount = menu.filter((m: any) => Number(m.originalPrice) > Number(m.price) && Number(m.price) > 0).length;
  const dealMax = menu.reduce((mx: number, m: any) => { const p = Number(m.price), o = Number(m.originalPrice); return o > p && p > 0 ? Math.max(mx, Math.round((1 - p / o) * 100)) : mx; }, 0);

  // SECRET EXPERIMENT (4 Dec): one dish card of the Swiggy-style grid
  const renderDish = (item: any, i: number) => {
            const itemImg = item.image || item.imageUrl || null;
            const isVeg = isVegItem(item);
            const itemId = String(item._id || item.id || i);
            const isAdded = addedId === itemId;
            const soldOut = item.isAvailable === false;
            const eliteLocked = !!item.isEliteOnly && !isUserElite;
            const optionGroups = productOptions(item);
            const variantGroup = optionGroups.find((g) => g.type === 'variant');
            const customizable = isCustomizable(item) || optionGroups.length > 0;
            // First useful tag: never one that just repeats the dish's category; a star only for bestseller-type tags.
            const catLc = String(item.category || '').trim().toLowerCase();
            const rawTag = Array.isArray(item.tags) ? item.tags.map((t: any) => String(t || '').trim()).find((t: string) => t && t.toLowerCase() !== catLc && !/^(pure\s*)?(veg|vegetarian|non[\s-]?veg|non[\s-]?vegetarian|egg|eggetarian)$/i.test(t)) || '' : '';
            const tag = rawTag ? rawTag.charAt(0).toUpperCase() + rawTag.slice(1) : '';
            const starTag = /best\s*-?\s*sell|recommend|popular|must\s*try|signature|chef/i.test(tag);

            return (
              <StaggeredSection key={itemId} delay={Math.min(i, 10) * 50} direction="up" style={st.gCell}>
              <CardPressable
                onPress={() => router.push(`/products/${itemId}` as any)}
                style={[st.gCard, { backgroundColor: cardBg, borderColor: border }, (soldOut || eliteLocked) && { opacity: 0.6 }]}
                accessibilityLabel={`${item.name}, ${formatINR(item.price)}`}
              >
                {itemImg ? (
                  <SafeImage source={{ uri: itemImg }} style={[st.gImg, { borderColor: border }]} maxWidth={420} placeholderIcon="fast-food-outline" />
                ) : (
                  <View style={[st.gImg, { borderColor: border, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#1F1F23' : '#F3F4F6' }]}>
                    <Ionicons name={isFoodStore ? 'restaurant-outline' : 'cube-outline'} size={32} color={isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.25)'} />
                  </View>
                )}
                <View style={st.gMeta}>
                  {isFoodStore && (
                    <View style={[st.vegDot, { marginBottom: 0, borderColor: isVeg ? '#22C55E' : '#AF3F3F' }]}>
                      {isVeg ? <View style={[st.vegDotInner, { backgroundColor: '#22C55E' }]} /> : <View style={st.nonVegTriangle} />}
                    </View>
                  )}
                  {!!tag && (
                    <View style={st.gTagRow}>
                      {starTag && <Ionicons name="star" size={11} color={accent} />}
                      <Text style={[st.gTag, { color: starTag ? accent : txtSec, fontWeight: starTag ? '800' : '700' }]} numberOfLines={1}>{tag.length > 16 ? `${tag.slice(0, 15)}…` : tag}</Text>
                    </View>
                  )}
                </View>
                <Text style={[st.gName, { color: txt }]} numberOfLines={2}>{item.name}</Text>
                {variantGroup
                  ? <Text style={[st.gSub, { color: txtSec }]} numberOfLines={1}>{(variantGroup.choices || []).map((c) => c.label).join(' · ')}</Text>
                  : null}
                <View style={st.gBottom}>
                  {/* The marked original price struck through, as on the dish page (phone test 6 Dec 2026: cards showed only ₹90). */}
                  <Text style={[st.gPrice, { color: txt }]} numberOfLines={1}>
                    {formatINR(variantGroup ? (fromPrice(optionGroups) ?? item.price) : item.price)}
                    {!variantGroup && Number(item.originalPrice) > Number(item.price) && Number(item.price) > 0 ? (
                      <>{'  '}<Text style={[st.gPriceWas, { color: txtSec }]}>{formatINR(item.originalPrice)}</Text></>
                    ) : null}
                  </Text>
                  <MenuAddControl
                    itemId={itemId}
                    soldOut={soldOut}
                    customizable={customizable}
                    isAdded={isAdded}
                    blocked={!orderable || eliteLocked || stallOffline}
                    closed={!orderable || stallOffline}
                    eliteLocked={eliteLocked}
                    tint={accent}
                    onAdd={() => handleAddToCart(item)}
                  />
                </View>
                {/* SECRET EXPERIMENT (idea 13): like Swiggy, the note sits right under ADD */}
                {customizable && !soldOut && <Text style={[st.gCustom, { color: txtSec }]}>Customisable</Text>}
              </CardPressable>
              </StaggeredSection>
            );
  };

  return (
    <View style={[st.container, { backgroundColor: isDark ? '#0A0A0B' : '#F9FAFB' }]}>
      {brand ? (
        <LinearGradient
          colors={[brand.primaryColor || '#1A0000', brand.secondaryColor || '#111111']}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        />
      ) : (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: isDark ? colors.bg : diet.pageDeep }} />
      )}

      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        onScroll={onMenuScroll}
        scrollEventThrottle={48}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadRestaurant('refresh'); }} tintColor={accent} colors={[accent]} />}
      >
        {/* Hero Banner */}
        <View style={st.hero}>
          {heroImg ? (
            <SafeImage source={{ uri: heroImg }} style={st.heroImg} maxWidth={800} placeholderIcon="storefront-outline" />
          ) : (
            <View style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#1A1A1F' : diet.top }}>
              <Ionicons name={isLocalVendor || !isFoodStore ? 'storefront-outline' : 'restaurant-outline'} size={64} color={isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.25)'} />
            </View>
          )}
          <View style={st.heroGrad} />

          {/* Back button */}
          <ActionPressable style={st.backBtn} accessibilityRole="button" accessibilityLabel="Back" onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(tabs)' as any);
            }
          }}>
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </ActionPressable>

          {/* Favorite Heart Button */}
          <ActionPressable
            style={st.favoriteBtn}
            onPress={toggleFavorite}
            sound="click"
            accessibilityRole="button"
            accessibilityLabel={isFavorite ? 'Remove from saved' : 'Save store'}
          >
            <PopOnChange value={isFavorite} scale={1.4}><Ionicons name={isFavorite ? 'heart' : 'heart-outline'} size={18} color={isFavorite ? '#EF4F5F' : '#6B7280'} /></PopOnChange>
          </ActionPressable>
        </View>

        {/* Floating Info Card */}
        <View style={[st.floatingInfoCard, { backgroundColor: cardBg, borderColor: border }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={[st.statusBadge, { backgroundColor: isOpen ? '#10B981' : '#6B7280' }]}>
                <Text style={st.statusBadgeText}>{isOpen ? 'Open now' : 'Closed'}</Text>
              </View>
            </View>
            {/* SECRET EXPERIMENT (idea 15): Swiggy-style green pill on the right. Same rule as Home (utils/storeBadge):
                a real rating, else "New" only for a recently listed store */}
            {(hasRating || isNewStore(restaurant)) && (
              <View style={{ alignItems: 'center' }}>
                <View style={[st.rPill, { backgroundColor: accent }]}>
                  <Text style={st.rPillTxt}>{hasRating ? ratingNum.toFixed(1) : 'New'}</Text>
                  {hasRating && <Ionicons name="star" size={12} color="#FFFFFF" />}
                </View>
                {hasRating && Number(restaurant.ratingCount) > 0 && <Text style={[st.rPillSub, { color: txtSec }]}>{plural(Number(restaurant.ratingCount), 'rating')}</Text>}
              </View>
            )}
          </View>

          <Text style={[st.infoCardName, { color: txt }]}>{restaurant.name}</Text>
          {/* SECRET EXPERIMENT: the store's own cuisine tags, its next campus slot, and where the rider meets you */}
          {Array.isArray(restaurant.tags) && restaurant.tags.length > 0 && (
            <Text style={[st.infoCuisine, { color: txtSec }]} numberOfLines={1}>
              {restaurant.tags.slice(0, 4).map((t: any) => { const x = String(t || '').trim(); return x.charAt(0).toUpperCase() + x.slice(1); }).filter(Boolean).join('  ·  ')}
            </Text>
          )}
          {/* Local stalls deliver themselves (6 Dec 2026): no ZenWe rider meet point for them. */}
          {(!!restaurant.nextSlotLabel || (!!(user as any)?.hostelBlock && !isLocalVendor)) && (
            <View style={st.infoChips}>
              {!!restaurant.nextSlotLabel && (
                <View style={[st.infoChip, { borderColor: accent, backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : mixHex(/^#[0-9a-f]{6}$/i.test(accent) ? accent : '#C8102E', '#FFFFFF', 0.92) }]}>
                  <Ionicons name="time" size={12} color={accent} />
                  <Text style={[st.infoChipTxt, { color: accent }]} numberOfLines={1}>{String(restaurant.nextSlotLabel).replace(/^Today\s+/i, '')}</Text>
                </View>
              )}
              {!!(user as any)?.hostelBlock && !isLocalVendor && (
                <View style={[st.infoChip, { borderColor: border }]}>
                  <Ionicons name="walk" size={12} color={txtSec} />
                  <Text style={[st.infoChipTxt, { color: txtSec }]} numberOfLines={1}>Rider meets you at {String((user as any).hostelBlock).trim()} gate</Text>
                </View>
              )}
            </View>
          )}
          {/* The store's own intro: a clean 3-line preview, "More" opens the full text in the owner's layout
              (headings, lists, **bold**: stores paste Markdown). It used to print every line, marks and all. */}
          {!!(restaurant.description || restaurant.stallDescription) && (() => {
            const full = String(restaurant.description || restaurant.stallDescription);
            const intro = firstParagraph(full);
            const hasMore = isStructured(full) || intro.length > 160;
            return (
              <View style={{ marginBottom: 8 }}>
                {descOpen && isStructured(full) ? (
                  <FormattedDescription text={full} color={txtSec} strong={txt} />
                ) : (
                  <Text style={[st.infoCardDesc, { color: txtSec, marginBottom: 0 }]} numberOfLines={descOpen ? undefined : 3}>{intro}</Text>
                )}
                {hasMore && (
                  <Text onPress={() => setDescOpen((v) => !v)} style={{ color: accent, fontSize: 12, fontWeight: '800', marginTop: 4 }} accessibilityRole="button">
                    {descOpen ? 'Less' : 'More'}
                  </Text>
                )}
              </View>
            );
          })()}

          {isLocalVendor && (
            <View style={[st.localVendorBadge, { backgroundColor: quietFill }]}>
              <Text style={[st.localVendorBadgeText, { color: txtSec }]}>Local stall</Text>
            </View>
          )}

          {/* Delivery & Time Details */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: border }}>
            <View style={{ flexDirection: 'row', gap: 12, flexShrink: 1 }}>
              {!!deliveryTimeText && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Ionicons name="time-outline" size={11} color={txtSec} />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: txtSec }}>{String(deliveryTimeText)}</Text>
                </View>
              )}
              {!!(restaurant.location || restaurant.campus) && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 }}>
                  <Ionicons name="location-outline" size={11} color={txtSec} />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: txtSec, flexShrink: 1 }} numberOfLines={1}>{restaurant.location || restaurant.campus}</Text>
                </View>
              )}
            </View>

            {isLocalVendor && !!vendorCall && (
              <TouchableOpacity
                style={[st.contactBtn, { borderColor: quietEdge }]}
                accessibilityRole="button"
                accessibilityLabel={`Call ${restaurant.name}`}
                onPress={() => callVendor(restaurant)}
              >
                <Ionicons name="call-outline" size={13} color={txt} />
                <Text style={[st.contactBtnText, { color: txt }]}>Call stall</Text>
              </TouchableOpacity>
            )}
          </View>
          {/* SECRET EXPERIMENT (4 Dec): Swiggy-style offer strip, from real menu prices or the store's own promo */}
          {(() => {
            // Only real offers: the store's own promo text, and its real cut prices.
            const offers: { title: string; sub: string }[] = [];
            if (restaurant.promoOffer) offers.push({ title: String(restaurant.promoOffer), sub: 'Offer from the store' });
            if (dealCount > 0) offers.push({ title: `Up to ${dealMax}% off`, sub: `${dealCount === 1 ? 'On 1 dish' : `On ${dealCount} dishes`} · price already cut` });
            offerCountRef.current = offers.length;
            if (!offers.length) return null;
            const o = offers[offerIdx % offers.length];
            return (
              <View style={[st.oStrip, { borderTopColor: border, overflow: 'hidden' }]}>
                <View style={[st.oBadge, { backgroundColor: accent }]}><Ionicons name="ticket" size={20} color="#FFFFFF" /></View>
                <Animated.View style={{ flex: 1, minWidth: 0, opacity: offerSlide.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }), transform: [{ translateY: offerSlide.interpolate({ inputRange: [-1, 0, 1], outputRange: [-10, 0, 10] }) }] }}>
                  <Text style={[st.oTitle, { color: txt }]} numberOfLines={1}>{o.title}</Text>
                  <Text style={[st.oSub, { color: txtSec }]} numberOfLines={1}>{o.sub}</Text>
                </Animated.View>
                {offers.length > 1 && <Text style={[st.oCount, { color: accent }]}>{(offerIdx % offers.length) + 1}/{offers.length}</Text>}
              </View>
            );
          })()}
          <FssaiLine storePage number={restaurant.fssaiLicenseNumber} color={txtSec} />
        </View>

        {isLocalVendor && (stallOffline ? (
          <NoticeCard icon="pause-circle-outline" title="Not taking orders right now" sub="You can still look at the menu." palette={notePalette} />
        ) : (
          <NoticeCard icon="storefront-outline" title={`${String(restaurant.name || '').trim() || 'This stall'} delivers this order`} sub="Pay them in cash on delivery." palette={notePalette} />
        ))}

        {/* Campus night closure (9 PM to 6 AM): one clear banner, from the store's flag or the campus check */}
        {/* A store taking orders for its next slot says so itself below (one note, not two). */}
        {/* Local stalls keep their own hours and deliver themselves: no campus delivery-slot banner (6 Dec 2026). */}
        <NightClosureBanner reopensAt={isLocalVendor ? null : restaurant.campusClosed ? (restaurant.opensAt || '06:00') : takesSlotOrders ? null : undefined} palette={notePalette} />
        {!isOpen && !restaurant.campusClosed && (
          takesSlotOrders && restaurant.nextSlotLabel ? (
            <NoticeCard
              icon="time-outline"
              title="Closed right now"
              sub={`You can order for ${restaurant.nextSlotLabel}${restaurant.nextSlotClosesAt ? ` (order by ${restaurant.nextSlotClosesAt})` : ''}.`}
              palette={notePalette}
            />
          ) : (
            <NoticeCard
              icon="time-outline"
              title={restaurant.closedReason ? String(restaurant.closedReason).replace(/[.\s]+$/, '') : 'Closed right now'}
              sub={`${!restaurant.closedReason && opensAtText ? `Opens at ${opensAtText}. ` : ''}You can browse the menu and order when it opens.`}
              palette={notePalette}
            />
          )
        )}

        {/* In-store search (shown once a menu is long enough to need it) */}
        {menu.length > 6 && (
          <View onLayout={(e) => { searchY.current = e.nativeEvent.layout.y; }} style={[st.menuSearch, { backgroundColor: cardBg, borderColor: border }, surfaceLift(isDark)]}>
            <Ionicons name="search-outline" size={16} color={txtSec} />
            <TextInput
              value={menuSearch}
              onChangeText={setMenuSearch}
              ref={searchRef}
              placeholder={`Search in ${restaurant.name || 'this store'}`}
              placeholderTextColor={txtSec}
              style={[st.menuSearchInput, { color: txt }]}
              returnKeyType="search"
              autoCorrect={false}
              accessibilityLabel="Search this menu"
            />
            {!!menuSearch && (
              <TouchableOpacity onPress={() => setMenuSearch('')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={17} color={txtSec} />
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Shop filters (Veg / Non-veg / Egg / Under ₹99): with the search and the categories; tap again to clear */}
        {shopChips.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
            {/* SECRET EXPERIMENT (4 Dec): Swiggy-style. Veg / Non-veg / Egg are small toggles (food mark + switch);
                Under ₹99 and Bestseller are plain outlined chips. Tap again to clear. */}
            {shopChips.map((f) => {
              const on = shopFilter === f.key;
              const isDiet = f.key === 'veg' || f.key === 'nonveg' || f.key === 'egg';
              return (
                <DopaminePressable
                  key={f.key}
                  style={[st.tChip, { backgroundColor: on && isDiet ? f.tint : on ? mixHex(f.tint, '#FFFFFF', 0.88) : cardBg, borderColor: on ? f.tint : border }]}
                  onPress={() => setShopFilter(on ? 'all' : f.key)}
                  sound="tabSwitch"
                  activeScale={0.94}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${f.label} only`}
                >
                  {isDiet ? (
                    <>
                      <View style={[st.tMark, { borderColor: on ? '#FFFFFF' : f.tint, backgroundColor: on ? '#FFFFFF' : 'transparent' }]}>
                        {f.key === 'nonveg'
                          ? <View style={[st.tTri, { borderBottomColor: f.tint }]} />
                          : <View style={[st.tDot, { backgroundColor: f.tint }]} />}
                      </View>
                      <Text style={[st.categoryText, { color: on ? '#FFFFFF' : txt }]} maxFontSizeMultiplier={1.3}>{f.label}</Text>
                      {on ? <Ionicons name="close" size={12} color="#FFFFFF" /> : null}
                    </>
                  ) : (
                    <>
                      {f.key === 'bestseller' ? <Ionicons name="star" size={12} color={accent} /> : null}
                      <Text style={[st.categoryText, { color: on ? f.tint : txt }]} maxFontSizeMultiplier={1.3}>{f.label}</Text>
                      {on ? <Ionicons name="close" size={12} color={f.tint} /> : null}
                    </>
                  )}
                </DopaminePressable>
              );
            })}
          </ScrollView>
        )}

        {/* Category Filter Pills (hidden while searching: the search covers every category) */}
        {/* SECRET EXPERIMENT (idea 16): no pills while "All" shows sections (the MENU button jumps instead), like Swiggy */}
        {categories.length > 2 && !menuQ && !grouped && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.categoryScroll} contentContainerStyle={{ paddingHorizontal: 16 }}>
            {categories.map(cat => {
              const isActive = activeCategory === cat;
              return (
                <DopaminePressable
                  key={cat}
                  style={[
                    st.categoryPill,
                    { backgroundColor: cardBg, borderColor: border },
                    isActive ? { backgroundColor: accent, borderColor: accent } : {}
                  ]}
                  onPress={() => setActiveCategory(cat)}
                  sound="tabSwitch"
                  activeScale={0.94}
                >
                  <Text style={[st.categoryText, { color: isActive ? '#FFF' : txt }]} maxFontSizeMultiplier={1.3}>
                    {String(cat)}
                  </Text>
                </DopaminePressable>
              );
            })}
          </ScrollView>
        )}

        {/* Menu Items */}
        <View style={{ padding: 16, paddingBottom: 120 }} onLayout={(e) => { menuBlockY.current = e.nativeEvent.layout.y; }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={[st.secBar, { backgroundColor: accent }]} />
            <Text style={[st.menuTitle, { color: txt, flex: 1 }]}>Full menu</Text>
            {grouped && menuGroups.length > 1 && (
              <Pressable onPress={() => setMenuSheet(true)} style={({ pressed }) => [st.secBtn, { borderColor: accent }, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel="Menu sections">
                <Ionicons name="list" size={15} color={accent} />
                <Text style={[st.secBtnTxt, { color: accent }]}>Sections</Text>
              </Pressable>
            )}
          </View>
          <Text style={[st.menuSub, { color: txtSec, marginLeft: 14 }]}>
            {menuQ ? `${plural(filteredMenu.length, 'match', 'matches')} for "${menuSearch.trim()}"` : plural(filteredMenu.length, 'item')}{shopFilterLabel ? ` · ${shopFilterLabel}` : ''}{hiddenByDiet > 0 ? ` · ${hiddenByDiet} hidden by your food preferences` : ''}
          </Text>

          {filteredMenu.length === 0 && menuQ ? (
            <View style={[st.emptyMenu, { backgroundColor: cardBg, borderColor: border }]}>
              <Ionicons name="search-outline" size={36} color={txtSec} style={{ marginBottom: 8 }} />
              <Text style={{ color: txt, fontSize: 14, fontWeight: '800', textAlign: 'center' }}>No matching items</Text>
              <Text style={{ color: txtSec, fontSize: 12, marginTop: 4, textAlign: 'center', lineHeight: 16 }}>
                {`Nothing on this menu matches "${menuSearch.trim()}". Try another word.`}
              </Text>
              <TouchableOpacity style={[st.emptyMenuBtn, { backgroundColor: accent }]} onPress={() => setMenuSearch('')}>
                <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '900' }}>Clear search</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {filteredMenu.length === 0 && !menuQ && shopFilter !== 'all' && (
            <View style={[st.emptyMenu, { backgroundColor: cardBg, borderColor: border }]}>
              <Ionicons name="filter-outline" size={36} color={txtSec} style={{ marginBottom: 8 }} />
              <Text style={{ color: txt, fontSize: 14, fontWeight: '800', textAlign: 'center' }}>{`No ${shopFilterLabel.toLowerCase()} items${activeCategory !== 'All' ? ` in ${activeCategory}` : ''}`}</Text>
              <TouchableOpacity style={[st.emptyMenuBtn, { backgroundColor: accent }]} onPress={() => setShopFilter('all')}>
                <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '900' }}>Show all items</Text>
              </TouchableOpacity>
            </View>
          )}

          {filteredMenu.length === 0 && !menuQ && shopFilter === 'all' && (
            <View style={[st.emptyMenu, { backgroundColor: cardBg, borderColor: border }]}>
              <Ionicons name={hiddenByDiet > 0 ? 'filter-outline' : 'file-tray-outline'} size={36} color={txtSec} style={{ marginBottom: 8 }} />
              <Text style={{ color: txt, fontSize: 14, fontWeight: '800', textAlign: 'center' }}>
                {hiddenByDiet > 0 ? 'Hidden by your food preferences' : 'No items here yet'}
              </Text>
              <Text style={{ color: txtSec, fontSize: 12, marginTop: 4, textAlign: 'center', lineHeight: 16 }}>
                {hiddenByDiet > 0
                  ? `Your ${DIET_MODE_LABELS[String(dietMode)] || 'food'} filter hides ${plural(hiddenByDiet, 'item')} from this store.`
                  : 'This store is still adding items. Check back later.'}
              </Text>
              {hiddenByDiet > 0 && dietMode !== 'all' && (
                <TouchableOpacity style={[st.emptyMenuBtn, { backgroundColor: accent }]} onPress={() => setDietMode('all')}>
                  <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '900' }}>Show all items</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* SECRET EXPERIMENT (4 Dec): Swiggy-style 2-column dish grid. Big square photo, veg mark + first tag,
              name, price and an outlined ADD under the photo. Our own colours and photos only. */}
          {(() => {
            // SECRET EXPERIMENT (4 Dec): Swiggy-style sections. With "All" and no search the dishes sit under
            // "Category (count)" headers that fold; otherwise one plain grid.
            if (!grouped) return <View style={st.gGrid}>{filteredMenu.slice(0, menuLimit).map(renderDish)}</View>;
            let left = menuLimit;
            secLabels.current = Object.fromEntries(menuGroups.map((g) => [g.key, g.label]));
            return menuGroups.map((g) => {
              const closed = foldedCats.includes(g.key);
              const take = closed ? [] : g.items.slice(0, Math.max(0, left));
              if (!closed) left -= take.length;
              return (
                <View key={g.key} style={st.secWrap} onLayout={(e) => { secY.current[g.key] = e.nativeEvent.layout.y; }}>
                  <Pressable
                    onPress={() => setFoldedCats((f) => (f.includes(g.key) ? f.filter((x) => x !== g.key) : [...f, g.key]))}
                    style={[st.secHead, { borderTopColor: border }]}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: !closed }}
                    accessibilityLabel={`${g.label}, ${g.items.length} items. ${closed ? 'Show' : 'Hide'}`}
                  >
                    <View style={[st.secBar, { backgroundColor: accent }]} />
                    <Text style={[st.secTitle, { color: txt }]} numberOfLines={1}>{g.label} <Text style={{ color: txtSec, fontWeight: '700' }}>· {g.items.length}</Text></Text>
                    <Ionicons name={closed ? 'chevron-down' : 'chevron-up'} size={20} color={txt} />
                  </Pressable>
                  {take.length > 0 && <View style={st.gGrid}>{take.map(renderDish)}</View>}
                </View>
              );
            });
          })()}
          {filteredMenu.length > menuLimit && (
            <View style={{ alignItems: 'center', paddingVertical: 12 }}>
              <ActivityIndicator size="small" color={accent} />
            </View>
          )}
        </View>
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* SECRET EXPERIMENT (4 Dec): Swiggy-style round "Menu" button: lists the sections, a tap jumps there */}
      {/* Sections lives in the menu heading and in the compact top bar (a floating pill covered dishes) */}
      <Modal visible={menuSheet} transparent animationType="fade" onRequestClose={() => setMenuSheet(false)}>
        <Pressable style={st.mBack} onPress={() => setMenuSheet(false)} accessibilityLabel="Close menu sections">
          <Pressable style={[st.mSheet, { backgroundColor: /^#[0-9a-f]{6}$/i.test(accent) ? mixHex(accent, '#000000', 0.55) : '#2A0A0E' }]}>
            <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
              {menuGroups.map((g) => (
                <Pressable key={g.key} onPress={() => jumpToSection(g.key)} style={st.mRow} accessibilityRole="button" accessibilityLabel={`${g.label}, ${g.items.length} ${g.items.length === 1 ? 'item' : 'items'}`}>
                  <Text style={st.mRowTxt} numberOfLines={1}>{g.label}</Text>
                  <Text style={st.mRowNum}>{g.items.length}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Floating Basket Bar (own component: re-renders alone when the basket changes) */}
      <RestaurantFloatingCart tint={accent} kind={basketKindOf({ isStall: isLocalVendor, vendorType: restaurant.vendorType })} onOpen={openBasket} />

      {customizingItem && (
        <CustomizeDrawer
          isOpen={!!customizingItem}
          onClose={() => setCustomizingItem(null)}
          onConfirm={handleCustomizeConfirm}
          itemName={customizingItem.name}
          basePrice={Number(customizingItem.price) || 0}
          tags={Array.isArray(customizingItem.tags) ? customizingItem.tags : []}
          category={customizingItem.category}
          isVegetarian={isVegItem(customizingItem)}
        />
      )}
      {pastHero ? <StatusBarScrim color={brand ? (brand.primaryColor || '#1A0000') : isDark ? colors.bg : diet.pageDeep} /> : null}
      {/* SECRET EXPERIMENT (idea 12): Swiggy-style compact bar after the hero: back, store name, search */}
      {pastHero && (
        <View style={[st.cBar, { paddingTop: topPad + 6, backgroundColor: brand ? (brand.primaryColor || '#1A0000') : isDark ? '#141417' : '#FFFFFF', borderBottomColor: brand ? 'rgba(255,255,255,0.12)' : border }]}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as any))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={st.cBtn}>
            <Ionicons name="chevron-back" size={22} color={brand ? '#FFFFFF' : txt} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            {/* Branded stores (own colours): the bar takes the brand colour with white text, so nothing is white on white */}
            <Text style={[st.cName, { color: brand ? '#FFFFFF' : txt }]} numberOfLines={1}>{restaurant.name}</Text>
            {grouped && !!curSec && <Text style={[st.cSec, { color: brand ? 'rgba(255,255,255,0.85)' : accent }]} numberOfLines={1}>{curSec}</Text>}
          </View>
          {grouped && menuGroups.length > 1 && (
            <Pressable onPress={() => setMenuSheet(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Menu sections" style={[st.cSecBtn, { backgroundColor: brand ? 'rgba(255,255,255,0.16)' : accent }]}>
              <Ionicons name="list" size={15} color="#FFFFFF" />
              <Text style={st.cSecBtnTxt}>Sections</Text>
            </Pressable>
          )}
          {menu.length > 6 && (
            <Pressable
              onPress={() => { scrollRef.current?.scrollTo({ y: Math.max(0, searchY.current - 90), animated: true }); setTimeout(() => searchRef.current?.focus(), 350); }}
              hitSlop={10} accessibilityRole="button" accessibilityLabel={`Search in ${restaurant.name || 'this store'}`} style={st.cBtn}
            >
              <Ionicons name="search" size={20} color={brand ? '#FFFFFF' : txt} />
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  emptyMenu: { alignItems: 'center', padding: 24, borderRadius: 20, borderWidth: 1, marginTop: 8 },
  emptyMenuBtn: { marginTop: 14, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 },
  container: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { width: '100%', height: 200, position: 'relative' },
  heroImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  heroGrad: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  backBtn: { position: 'absolute', top: Platform.OS === 'android' ? 36 : 50, left: 16, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  favoriteBtn: { position: 'absolute', top: Platform.OS === 'android' ? 36 : 50, right: 16, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center', zIndex: 2, ...SHADOWS.card },
  
  // Floating Card Overlap Style
  floatingInfoCard: { marginHorizontal: 16, marginTop: -32, borderRadius: 24, padding: 16, borderWidth: 1, ...SHADOWS.card, shadowOpacity: 0.15 },
  infoCardName: { fontSize: 20, fontWeight: '900', letterSpacing: 0.5, marginBottom: 4 },
  infoCardDesc: { fontSize: 12, fontWeight: '500', lineHeight: 14, marginBottom: 8 },
  localVendorBadge: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginVertical: 4 },
  localVendorBadgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, alignSelf: 'flex-start' },
  statusBadgeText: { fontSize: 12, fontWeight: '800', color: '#fff', letterSpacing: 0.2 },
  
  contactBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  contactBtnText: { fontSize: 12, fontWeight: '800' },

  brandTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start' },
  brandTagText: { fontSize: 12, fontWeight: '900', color: '#fff', letterSpacing: 3 },
  menuTitle: { fontSize: 16, fontWeight: '900', letterSpacing: 0.2, marginBottom: 2 },
  menuSub: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2, marginBottom: 16 },
  // SECRET EXPERIMENT (4 Dec): menu loading skeleton
  skCard: { marginHorizontal: 16, marginTop: -40, borderRadius: 24, padding: 16 },
  skGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 14 },
  // SECRET EXPERIMENT (4 Dec): store card extras
  infoCuisine: { fontSize: 13, fontWeight: '600', marginTop: 2, marginBottom: 6 },
  infoChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  infoChip: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  infoChipTxt: { fontSize: 12, fontWeight: '800', flexShrink: 1 },
  // SECRET EXPERIMENT (4 Dec): ideas 12-15
  cBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 95, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  cBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  cName: { fontSize: 17, fontWeight: '900', letterSpacing: -0.2 },
  cSec: { fontSize: 12, fontWeight: '800', marginTop: 1 },
  gCustom: { fontSize: 11, fontWeight: '700', textAlign: 'right', marginTop: 4 },
  rPill: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#15803D', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
  rPillTxt: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  rPillSub: { fontSize: 11, fontWeight: '700', marginTop: 3 },
  // SECRET EXPERIMENT (4 Dec): offer strip + floating Menu button and sheet
  oStrip: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, paddingTop: 12, borderTopWidth: 1 },
  oBadge: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  oBadgeTxt: { color: '#FFFFFF', fontSize: 17, fontWeight: '900', transform: [{ rotate: '-45deg' }] },
  oTitle: { fontSize: 15.5, fontWeight: '900' },
  oSub: { fontSize: 12.5, fontWeight: '700', marginTop: 1 },
  oCount: { fontSize: 13, fontWeight: '900', marginLeft: 6 },
  mBtnWrap: { position: 'absolute', right: 18, bottom: 104, zIndex: 90 },
  mBtn: { height: 48, paddingHorizontal: 18, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, zIndex: 90, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  mBtnTxt: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '900', letterSpacing: 0.2 },
  mBack: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-start', alignItems: 'flex-end', paddingRight: 14, paddingTop: 110 },
  secBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  secBtnTxt: { fontSize: 13, fontWeight: '900' },
  cSecBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7, marginRight: 4 },
  cSecBtnTxt: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' },
  mSheet: { width: 270, borderRadius: 22, paddingVertical: 10, paddingHorizontal: 18 },
  mRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 11, gap: 10 },
  mRowTxt: { flex: 1, color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  mRowNum: { color: 'rgba(255,255,255,0.75)', fontSize: 14, fontWeight: '700' },
  // SECRET EXPERIMENT (4 Dec): Swiggy-style toggle chips and folding sections
  tChip: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 38, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, marginRight: 8 },
  tMark: { width: 15, height: 15, borderWidth: 1.6, borderRadius: 3.5, alignItems: 'center', justifyContent: 'center' },
  tDot: { width: 6.5, height: 6.5, borderRadius: 3.25 },
  tTri: { width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 4, borderBottomWidth: 7, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  tTrack: { width: 34, height: 18, borderRadius: 9, justifyContent: 'center', paddingHorizontal: 1 },
  tKnob: { width: 16, height: 16, borderRadius: 8, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  secWrap: { marginTop: 4 },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 16, paddingBottom: 12, borderTopWidth: StyleSheet.hairlineWidth },
  secBar: { width: 4, height: 20, borderRadius: 2, marginRight: 10 },
  secTitle: { flex: 1, fontSize: 18, fontWeight: '900', letterSpacing: -0.2 },
  // SECRET EXPERIMENT (4 Dec): Swiggy-style 2-column dish grid
  gGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 6 },
  gCell: { width: '48.2%', marginBottom: 14 },
  // flexGrow: the two cards of a row share the taller one's height; no fixed two-line name box (owner, 5 Dec: white gap under short names)
  gCard: { width: '100%', flexGrow: 1, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 8, paddingBottom: 10, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  gImg: { width: '100%', aspectRatio: 1, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  gMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9, minHeight: 14 },
  gTagRow: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 },
  gTag: { fontSize: 12, fontWeight: '800', flexShrink: 1 },
  gName: { fontSize: 14.5, fontWeight: '700', lineHeight: 19, marginTop: 5 },
  gSub: { fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  gBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 10, gap: 6 },
  gPrice: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  gPriceWas: { fontSize: 12, fontWeight: '600', textDecorationLine: 'line-through' },
  menuCard: { flexDirection: 'row', padding: 12, borderRadius: 24, marginBottom: 12, borderWidth: 1, alignItems: 'center' },
  menuInfo: { flex: 1, paddingRight: 12 },
  vegDot: { width: 12, height: 12, borderWidth: 1.5, borderRadius: 3, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  vegDotInner: { width: 5, height: 5, borderRadius: 2.5 },
  nonVegTriangle: {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderLeftWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomWidth: 6.5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#AF3F3F',
  },
  menuItemName: { fontSize: 13, fontWeight: '900', marginBottom: 2 },
  menuItemPrice: { fontSize: 14, fontWeight: '900', marginBottom: 4 },
  
  // Right Image container with floating button
  imgBtnContainer: { width: 90, height: 90, position: 'relative', alignItems: 'center', justifyContent: 'flex-end' },
  menuItemImg: { width: '100%', height: '100%', borderRadius: 16 },
  floatingAddWrap: { position: 'absolute', bottom: -8, zIndex: 10, width: '100%', alignItems: 'center' },
  menuAddBtn: { width: 72, paddingVertical: 6, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', ...SHADOWS.card },
  menuAddBtnText: { fontSize: 12, fontWeight: '900', letterSpacing: 0.2 },

  // Interactive stepper styles
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: 76,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
    ...SHADOWS.card,
    elevation: 4,
  },
  stepperActionBtn: {
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperActionText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
    lineHeight: 16,
  },
  stepperCountText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#FFFFFF',
  },

  // Promo Codes Styles
  promoTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, marginTop: 12 },
  promoSectionTitle: { fontSize: 12, fontWeight: '900', letterSpacing: 2 },
  swipeText: { fontSize: 12, fontWeight: '700' },
  promoCard: { width: 220, padding: 12, borderRadius: 16, borderStyle: 'dashed', borderWidth: 1.5, marginRight: 12 },
  promoCodeBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginBottom: 6 },
  promoCodeText: { fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  promoDescText: { fontSize: 12, fontWeight: '800' },
  promoSubText: { fontSize: 12, fontWeight: '600', marginTop: 4 },

  // Category Filter Pills
  categoryScroll: { marginVertical: 12 },
  menuSearch: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 12, paddingHorizontal: 14, height: 42, borderRadius: 14, borderWidth: 1 },
  menuSearchInput: { flex: 1, fontSize: 13, fontWeight: '600', paddingVertical: 0 },
  categoryPill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, marginRight: 8, borderWidth: 1 },
  categoryText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.2 },
  shopChip: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  // Floating Cart styles
  floatingCartContainer: {
    position: 'absolute', 
    bottom: 24, 
    left: 16, 
    right: 16, 
    zIndex: 100,
  },
  floatingCart: { 
    height: 56, 
    borderRadius: 28, 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    paddingHorizontal: 24,
    shadowColor: '#EF4F5F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  badgeContainer: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFF', fontSize: 12, fontWeight: '900' },
  floatingCartText: { fontSize: 13, fontWeight: '900', letterSpacing: 0.2 },
  proceedText: { fontSize: 12, fontWeight: '900' },
});
// BUST_CACHE_2026_07_19_00_42
