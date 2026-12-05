import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Platform,
  Alert,
  BackHandler,
} from 'react-native';
import ActivityIndicator from '../components/ZenLoader'; // ZenWe loader (bowl + steam) in place of the circular spinner
import { KeyboardAvoidingView } from '../components/KeyboardAvoidingView';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useRouter, useLocalSearchParams, useNavigation } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/theme';
import { API_URL, ENDPOINTS } from '../constants/api';
import {
  useCart,
  useBasketQuote,
  isBasketKind,
  BASKET_ORDER_TITLES,
  BasketKind,
  useServiceability,
  useDeliverySlots,
  isCustomRequest,
  storeGroupsOf,
  toOrderLine,
  friendlyNetworkMessage,
  newIdempotencyKey,
  DELIVERY_INSTRUCTIONS,
  DELIVERY_INSTRUCTIONS_KEY,
  type CartItem,
  type OrderQuote,
} from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useDietLight } from '../components/local/dietLightTheme';
import { dietNow, isDarkNow, mixHex, themedSheet } from '../utils/themeNow';
import { apiFetch } from '../utils/auth';
import { readCache, writeCache, useSWRJson } from '../utils/swrCache';
import { StaggeredSection, FloatingPulse, BounceIn } from '../components/AnimatedSection';
import DopaminePressable, { ActionPressable } from '../components/DopaminePressable';
import { stallErrorMessage, stallPayCopy } from '../utils/localVendor';
import { cleanBlock, cleanRoom as cleanRoomNo, saveHostelToProfile } from '../utils/hostel';
import FssaiLine from '../components/FssaiLine';
import DeliverySlotPicker from '../components/DeliverySlotPicker';
import { pickSlot } from '../utils/deliverySlots';
import { Ionicons } from '@expo/vector-icons';
import { formatINR, formatClock, plural } from '../utils/format';
import { plainDiscountLabel } from '../utils/billLabel';
import { useTopInset } from '../utils/useTopInset';
import { syncPlaces, addPlace, removePlace, placeText, placeFromText, PLACE_LABELS, type SavedPlace } from '../utils/savedAddresses';
import { setCollege, clearCollege, AMRITA_DROP } from '../utils/college';
import { goHome } from '../utils/goHome';
import SymbolIcon from '../components/SymbolIcon';
import SafeImage from '../components/SafeImage';

/** Savings / ready green and warning red, a deeper step on light cards so small text passes contrast. */
const SAVE_GREEN = (dark: boolean) => (dark ? '#34D399' : '#047857');
const WARN_RED = (dark: boolean) => (dark ? '#F87171' : '#B91C1C');

const PLACE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  Hostel: 'home-outline', Library: 'library-outline', Lab: 'flask-outline', Friend: 'people-outline', Other: 'location-outline',
};

type IonName = React.ComponentProps<typeof Ionicons>['name'];

type CampusKey = 'srmap' | 'amrita'; // owner, 24 Nov 2026: SRM AP and Amrita only
type PayMethod = 'COD' | 'Wallet';

/** Exactly what the customer confirmed: placed as-is (never re-read from a later render). */
interface OrderSnapshot {
  sig: string;
  orderLines: CartItem[];
  customLines: CartItem[];
  paymentMethod: PayMethod;
  couponCode: string | null;
  /** Door delivery chosen (SRM AP; the server adds its ₹10 only where it is offered). */
  doorDelivery: boolean;
  isStallOrder: boolean;
  stallName: string;
  /** The bill shown in the confirm dialog; the server refuses with PRICE_CHANGED if it moved. */
  expectedTotal: number | null;
  campus: CampusKey;
  deliveryAddress: string;
  basketAddress: string;
  deliveryNotes: string[];
  /** Delivery slot id ('2026-10-27|S1') + its label; null when the server runs without slots. */
  deliverySlot: string | null;
  slotLabel: string | null;
}

/** An order request whose outcome we never heard (timeout / dropped connection). */
interface UnsettledAttempt {
  sig: string;
  key: string;
  startedAt: number;
  cartKeys: string[];
}

const CHECKOUT_CAMPUS_KEY = 'zenvy_checkout_campus';
const isCampusKey = (v: any): v is CampusKey => v === 'srmap' || v === 'amrita';
/** Best guess from a college email (e.g. name@srmap.edu.in); null = the customer picks. */
const campusFromEmail = (email?: string | null): CampusKey | null => {
  const domain = String(email || '').toLowerCase().split('@')[1] || '';
  if (/(^|\.)srmap\./.test(domain)) return 'srmap';
  if (/amrita/.test(domain)) return 'amrita';
  return null;
};

interface ExtraItem {
  id: string;
  name: string;
  price: number;
  emoji?: string | null;
  image?: string | null;
  restaurantId: string;
  storeName?: string;
}

interface UserCoupon {
  id: string;
  code: string;
  type: string;
  label?: string;
  expiresInDays?: number | null;
}

// Server answers about colleges (backend utils/campuses): the basket or the college has to change, not the bill.
const COLLEGE_CODES = ['STORE_NOT_AT_CAMPUS', 'CAMPUS_PAUSED', 'CAMPUS_SOON', 'CAMPUS_CLOSED'];
// Campuses the order service delivers to (server: resolveCampus in orderController).
// The label also starts the delivery address sent to the server ("SRM AP - Ganga, Room 304").
const CAMPUSES: { key: CampusKey; label: string; sub: string; code: string }[] = [
  { key: 'srmap', label: 'SRM AP', sub: 'SRM University AP', code: 'SRMAP' },
  { key: 'amrita', label: 'Amrita', sub: 'Amrita University', code: 'AMRITA' },
];

// Which add-on shelf (GET /api/catalogue/items?type=extras&for=…) fits the dishes in the basket.
function detectDishType(name: string): string {
  const n = name.toLowerCase();
  if (/cake|pastry|brownie|cupcake|cheesecake|gateau|truffle/.test(n)) return 'cake';
  if (/pizza|calzone/.test(n)) return 'pizza';
  if (/biryani|biriyani|pulao|rice bowl/.test(n)) return 'biryani';
  if (/juice|shake|coffee|tea|chai|lassi|smoothie|lemonade|mojito|frappe|milkshake/.test(n)) return 'beverage';
  if (/sweet|laddu|ladoo|barfi|halwa|jalebi|kaju|peda|mysore pak|mithai/.test(n)) return 'sweets';
  if (/burger|sandwich|wrap|sub|roll|frank|hotdog/.test(n)) return 'burger';
  if (/ice cream|kulfi|falooda|sundae|gelato/.test(n)) return 'dessert';
  if (/chicken|tandoori|kebab|tikka|grilled/.test(n)) return 'chicken';
  if (/noodle|chowmein|fried rice|manchurian|momos/.test(n)) return 'chinese';
  if (/dosa|idli|uttapam|vada|sambar|upma/.test(n)) return 'south';
  return 'meal';
}

const cleanRoom = (room: any) => cleanRoomNo(room);

/** "Ganga, Room 304" / "Ganga Block, 304" -> { block, room }; null when the box holds something else. */
const parseHostelAddress = (addr: string): { block: string; room: string } | null => {
  const m = String(addr || '').match(/^\s*([^,]{2,60}?)\s*,\s*(?:room\s*(?:no\.?|#)?\s*)?([A-Za-z0-9][A-Za-z0-9\/-]{0,19})\s*$/i);
  if (!m || /^\d+$/.test(m[1].trim())) return null;
  return { block: cleanBlock(m[1]), room: cleanRoom(m[2]) };
};

export default function CheckoutScreen() {
  // Real status-bar inset, never less than the old fixed padding (utils/useTopInset)
  const topPad = useTopInset();
  const router = useRouter();
  const { baskets, basketCounts, activeBasket, setActiveBasket, addToCart, setCart, removeItems: removeAnyItems } = useCart();
  // Delivery checkouts: /checkout?basket=restaurant|store|stall orders only that basket (default: the active one).
  // The Campus store tab never comes here (its stalls book through the campus booking screen, see below).
  const { basket: basketParamRaw, store: storeParamRaw } = useLocalSearchParams<{ basket?: string | string[]; store?: string | string[] }>();
  const basketParam = Array.isArray(basketParamRaw) ? basketParamRaw[0] : basketParamRaw;
  const requestedKind: BasketKind = isBasketKind(basketParam) ? basketParam : activeBasket;
  const campusRequested = requestedKind === 'campus';
  const basketKind: BasketKind = campusRequested ? 'restaurant' : requestedKind;
  // Every basket can hold several shops (restaurants 5 Nov, Groceries and Local stores 6 Nov 2026): checkout places
  // ONE shop's order (?store=<id>, default the first shop); the other shops stay in the basket for their own order.
  const storeParam = String((Array.isArray(storeParamRaw) ? storeParamRaw[0] : storeParamRaw) || '');
  const restaurantGroups = useMemo(() => storeGroupsOf(baskets[basketKind]), [basketKind, baskets]);
  const checkoutStoreId: string | null = restaurantGroups.length === 0
    ? null
    : (restaurantGroups.find((g) => g.storeId === storeParam) || restaurantGroups[0]).storeId || null;
  const cart = useMemo(
    () => (checkoutStoreId ? (restaurantGroups.find((g) => g.storeId === checkoutStoreId)?.lines || []) : baskets[basketKind]),
    [checkoutStoreId, restaurantGroups, baskets, basketKind]
  );
  const totalItems = checkoutStoreId ? cart.reduce((n, l) => n + l.quantity, 0) : basketCounts[basketKind];
  const removeItems = (m: { ids?: string[]; names?: string[] }) => removeAnyItems({ ...m, basket: basketKind });
  // A campus stall is booked on its own booking screen (campus booking API, pickup, no delivery or platform fee).
  useEffect(() => {
    if (!campusRequested) return;
    if (storeParam) router.replace(`/campus-booking/cart/${encodeURIComponent(storeParam)}` as any);
    else router.replace('/(tabs)/basket?basket=campus' as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campusRequested]);
  useEffect(() => {
    if (campusRequested) return;
    if (activeBasket !== basketKind) setActiveBasket(basketKind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basketKind]);
  // After an order: back to the Basket tab on this (now empty) basket, with the order on top.
  const { user, refreshUser, setUser } = useAuth();
  const { isDark, colors } = useTheme();
  // Owner, 10 Nov 2026: one look - the diet accent (red Non-veg / green Veg) replaces the red / gold split; in dark a
  // deeper fill so white labels on it stay readable.
  const diet = useDietLight();
  const dFill = diet.isDark ? mixHex(diet.acc, '#000000', 0.3) : diet.acc;

  const navigation = useNavigation();
  // No silent default: the last campus picked here, else the college email's campus, else the customer picks.
  const [campus, setCampusState] = useState<CampusKey | null>(null);
  const campusTouchedRef = useRef(false);
  const landmarkRef = useRef<TextInput>(null); // the address field's Next key moves here
  // Colleges' status (GET /api/config/campuses): a coming-soon college cannot be picked, a paused one says so (the
  // server refuses both; same defaults as the server until it answers).
  const campusesSWR = useSWRJson<{ campuses?: { key: string; status: string }[] }>('/api/config/campuses', { freshMs: 30 * 1000 });
  const campusStatus = (key: CampusKey): 'open' | 'paused' | 'soon' => {
    const row = campusesSWR.data?.campuses?.find((c) => c.key === key);
    if (row) return row.status === 'paused' || row.status === 'soon' ? row.status : 'open';
    return 'open';
  };
  // Destructive only on the server's answer (never on the built-in defaults while it loads): once Amrita opens, a
  // student's Amrita pick must not be wiped for a moment on every checkout.
  const statusKnown = Array.isArray(campusesSWR.data?.campuses);
  const campusSoon = statusKnown && campus ? campusStatus(campus) === 'soon' : false;
  // A saved college that is not open yet (picked in an older build): forgotten here and for every list, so the
  // student picks an open one instead of every bill failing with "starts soon".
  useEffect(() => { if (campusSoon) { setCampusState(null); clearCollege(); } }, [campusSoon]);
  const setCampus = (key: CampusKey) => {
    campusTouchedRef.current = true;
    setCampusState(key);
    // The student's college for every list too (utils/college: saved under the same key, lists refresh for it).
    setCollege(key);
  };
  const [address, setAddress] = useState('');
  // The address box turns red only after the student has been in it (or tried to place), not on arrival.
  const [addressTouched, setAddressTouched] = useState(false);
  const [focusedField, setFocusedField] = useState<'address' | 'landmark' | null>(null);
  // Amrita has one drop point, its main gate (owner, 24 Nov 2026): no hostel block or room is asked there.
  const isAmrita = campus === 'amrita';
  useEffect(() => {
    if (isAmrita) setAddress(AMRITA_DROP);
    else setAddress((prev) => (prev === AMRITA_DROP ? '' : prev));
  }, [isAmrita]);
  // Saved places (utils/savedAddresses): local list, synced to the account when signed in
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [pickingLabel, setPickingLabel] = useState(false);
  const [landmark, setLandmark] = useState('');
  const [instructionIds, setInstructionIds] = useState<string[]>([]);
  const [campusBlocks, setCampusBlocks] = useState<Record<string, string[]>>({});
  const [savingHostel, setSavingHostel] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PayMethod>('COD');
  // Door delivery (owner, 24 Nov 2026): optional ₹10 for the rider to come to the room door. SRM AP only.
  const [doorDelivery, setDoorDelivery] = useState(false);

  const [coupons, setCoupons] = useState<UserCoupon[]>([]);
  const [couponCode, setCouponCode] = useState<string | null>(null);

  // Rewards "Use now" opens checkout with ?coupon=CODE. The quote drops it (COUPON_INVALID) if it is not usable.
  const { coupon: couponParam } = useLocalSearchParams<{ coupon?: string | string[] }>();
  // Codes are matched exactly by the server: keep the link's case.
  const couponFromLink = String((Array.isArray(couponParam) ? couponParam[0] : couponParam) || '').trim();
  const couponLinkAppliedRef = useRef(false);
  useEffect(() => {
    if (couponLinkAppliedRef.current || !couponFromLink) return;
    couponLinkAppliedRef.current = true;
    setCouponCode(couponFromLink.slice(0, 40));
  }, [couponFromLink]);

  const [extras, setExtras] = useState<ExtraItem[]>([]);

  const [placing, setPlacing] = useState(false);
  const placingRef = useRef(false);
  // The confirm dialog is open: a second tap must not stack another one.
  const confirmOpenRef = useRef(false);
  // Set while an order request's outcome is unknown: retries reuse its key (same basket) and
  // look in recent orders first, so a request that did get through is never placed twice.
  const attemptRef = useRef<UnsettledAttempt | null>(null);
  // Separate key for the Mega Basket shopping list, tied to its exact contents and kept across retries
  // until the server answers, so a timed-out request that was processed is not created twice.
  const basketKeyRef = useRef<{ sig: string; key: string } | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);
  // A missing college, address or slot scrolls to that section (2 Nov 2026: after "Pick your college" the page
  // stayed at the bottom with the college picker off screen); the address case puts the cursor in the field.
  const scrollRef = useRef<ScrollView>(null);
  const addressRef = useRef<TextInput>(null);
  const sectionY = useRef({ college: 0, slot: 0 });
  // Instant: the alert that opens with it cancels a smooth scroll on the web.
  const scrollToSection = (key: 'college' | 'slot') => scrollRef.current?.scrollTo({ y: Math.max(0, sectionY.current[key] - 12), animated: false });

  const orderLines = useMemo(() => cart.filter((i) => !isCustomRequest(i)), [cart]);
  const customLines = useMemo(() => cart.filter((i) => isCustomRequest(i)), [cart]);
  const hasOrder = orderLines.length > 0;
  const hasCustom = customLines.length > 0;

  const { quote, loading: quoteLoading, error: quoteError, refresh: refreshQuote } = useBasketQuote(couponCode, !!user, true, basketKind, checkoutStoreId, doorDelivery);
  const { serviceability, refresh: refreshServiceability } = useServiceability();
  // CampusBites stall basket: the stall delivers, cash on delivery to the stall, no coupons / add-ons.
  const isStallOrder = hasOrder && (quote ? quote.fulfilment === 'VENDOR' : orderLines.some((i) => i.isStall));
  // Door delivery is offered on rider-delivered orders to SRM AP (the server decides: quote.doorDeliveryAvailable).
  const doorDeliveryOffered = hasOrder && !isStallOrder && campus === 'srmap' && quote?.doorDeliveryAvailable !== false;
  const doorDeliveryOn = doorDelivery && doorDeliveryOffered;
  const doorDeliveryPrice = Number(quote?.doorDeliveryPrice) || 10;
  useEffect(() => { if (doorDelivery && !doorDeliveryOffered && quote) setDoorDelivery(false); }, [doorDelivery, doorDeliveryOffered, quote]);
  const stallName = (isStallOrder && (quote?.store?.name || orderLines.find((i) => i.isStall)?.restaurantName)) || 'the stall';
  const isClosed = (quote?.serviceability?.open === false) || serviceability?.open === false;
  const reopensAt = serviceability?.reopensAt || quote?.serviceability?.reopensAt || null;
  const closedMessage = quote?.serviceability?.message || serviceability?.message ||
    (reopensAt
      ? `Campus stores are closed for the night. Ordering opens again at ${formatClock(reopensAt)}.`
      : 'Campus stores are closed for the night. Ordering opens again in the morning.');

  // ── Delivery slot (server: utils/deliverySlots) ──
  // The food / store / stall order takes its slots from the quote (lead from the items, store hours). A
  // shopping list on its own asks GET /api/orders/delivery-slots?type=list. One pick covers both: a slot open
  // for the order is open for the list too (the list's lead is never longer).
  const { info: listSlots, loading: listSlotsLoading, refresh: refreshListSlots } = useDeliverySlots('list', hasCustom && !hasOrder);
  const slotInfo = hasOrder ? (quote?.deliverySlots ?? null) : (hasCustom ? listSlots : null);
  const slotsOn = !!slotInfo && Array.isArray(slotInfo.slots) && slotInfo.slots.length > 0;
  const [slotId, setSlotId] = useState<string | null>(null);
  const [slotNote, setSlotNote] = useState<string | null>(null);
  useEffect(() => {
    // Keep the pick while it is still open; otherwise the earliest open slot.
    setSlotId((prev) => pickSlot(slotInfo, prev));
  }, [slotInfo]);
  const selectedSlot = slotsOn ? (slotInfo!.slots.find((x) => x.id === slotId && x.open) || null) : null;
  const refreshSlots = () => { if (hasOrder) refreshQuote(); else refreshListSlots(); };

  // Latest bill, read by the confirm dialog's button (its closure is from an earlier render).
  const quoteRef = useRef<OrderQuote | null>(quote);
  quoteRef.current = quote;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let saved: string | null = null;
      try { saved = await AsyncStorage.getItem(CHECKOUT_CAMPUS_KEY); } catch {}
      if (cancelled || campusTouchedRef.current) return;
      const guess = isCampusKey(saved) ? saved : campusFromEmail((user as any)?.email);
      if (guess) {
        setCampusState(guess);
        // The college email's campus is the student's college for the lists and the bill too.
        if (!isCampusKey(saved)) setCollege(guess);
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  // Leaving while the order is being placed would hide its outcome: block back until it settles.
  useEffect(() => {
    try { (navigation as any)?.setOptions?.({ gestureEnabled: !placing }); } catch {}
    if (!placing) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      Alert.alert('Placing your order', 'Hang on a moment, we are confirming your order.');
      return true;
    });
    return () => sub.remove();
  }, [placing, navigation]);

  useEffect(() => {
    let alive = true;
    syncPlaces((user as any)?.id || null).then((list) => { if (alive) setPlaces(list); }).catch(() => {});
    return () => { alive = false; };
  }, [(user as any)?.id]);

  // Prefill the address from the profile
  useEffect(() => {
    if (!user) return;
    const block = (user as any)?.hostelBlock;
    const room = cleanRoom((user as any)?.roomNumber);
    setAddress((prev) => {
      if (prev) return prev;
      if (block && room) return `${block}, Room ${room}`;
      if (block) return String(block);
      return (user as any)?.address || '';
    });
  }, [user]);

  // Delivery notes picked on the Basket tab
  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(DELIVERY_INSTRUCTIONS_KEY);
        const parsed = stored ? JSON.parse(stored) : null;
        if (Array.isArray(parsed) && mountedRef.current) setInstructionIds(parsed.filter((x) => typeof x === 'string'));
      } catch {}
    })();
  }, []);

  // Hostel blocks per campus come from the campus directory (admin-managed)
  useEffect(() => {
    let cancelled = false;
    const apply = (data: any[]) => {
      const map: Record<string, string[]> = {};
      data.forEach((c: any) => {
        const code = String(c?.code || '').toUpperCase().replace(/[^A-Z]/g, '');
        const match = CAMPUSES.find((k) => code.startsWith(k.code));
        const blocks = c?.settings?.hostelBlocks;
        if (match && Array.isArray(blocks)) {
          map[match.key] = blocks.filter((b: any) => typeof b === 'string' && b.trim()).slice(0, 16);
        }
      });
      setCampusBlocks(map);
    };
    (async () => {
      // The campus directory rarely changes: chips paint from the last good copy, then refresh
      const cached = await readCache<any[]>('campus:campuses');
      if (!cancelled && cached && Array.isArray(cached.data)) apply(cached.data);
      try {
        const res = await apiFetch(`${API_URL}/api/campus/campuses`);
        const data = await res.json().catch(() => null);
        if (cancelled || !res.ok || !Array.isArray(data)) return;
        writeCache('campus:campuses', data);
        apply(data);
      } catch {
        // Chips are a shortcut only; the address field always works.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Usable coupons
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch(`${API_URL}/api/rewards/coupons`);
        const data = await res.json().catch(() => null);
        if (!cancelled && res.ok && Array.isArray(data)) setCoupons(data);
      } catch {
        // No coupons shown; checkout still works.
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  // A coupon the server refuses for this basket (not valid any more, another store, a missing item, below its
  // minimum, or it would save nothing) is dropped with the server's reason, so the bill comes back at once.
  useEffect(() => {
    const code = String(quoteError?.code || '');
    if (couponCode && code.startsWith('COUPON_') && code !== 'COUPON_NOT_FOR_STALL') {
      Alert.alert('Coupon not applied', quoteError?.message || 'This coupon does not work on this order.');
      setCouponCode(null);
    }
  }, [quoteError, couponCode]);

  // Stall orders take no coupon (COUPON_NOT_FOR_STALL): drop it quietly, the coupon section is hidden for them.
  useEffect(() => {
    if (couponCode && (isStallOrder || quoteError?.code === 'COUPON_NOT_FOR_STALL')) setCouponCode(null);
  }, [quoteError, couponCode, isStallOrder]);

  // Wallet is not possible when the balance is short, or for a stall (cash to the stall only)
  useEffect(() => {
    if (paymentMethod === 'Wallet' && ((quote && quote.canPayWithWallet === false) || isStallOrder)) setPaymentMethod('COD');
  }, [quote, paymentMethod, isStallOrder]);

  // "Pairs well with your order": real add-ons from the catalogue
  const dishTypesKey = useMemo(() => {
    const types = new Set(orderLines.filter((i) => !i.isAddOn).map((i) => detectDishType(i.name)));
    return [...types].slice(0, 3).sort().join(',');
  }, [orderLines]);

  useEffect(() => {
    if (!dishTypesKey) { setExtras([]); return; }
    let cancelled = false;
    (async () => {
      try {
        const lists = await Promise.all(dishTypesKey.split(',').map(async (t) => {
          const res = await fetch(`${API_URL}/api/catalogue/items?type=extras&for=${encodeURIComponent(t)}`);
          const data = await res.json().catch(() => null);
          return res.ok && data && Array.isArray(data.items) ? data.items : [];
        }));
        if (cancelled) return;
        const seen = new Set<string>();
        const result: ExtraItem[] = [];
        lists.flat().forEach((it: any) => {
          const id = String(it?.id || it?._id || '');
          if (!id || seen.has(id) || it.isAvailable === false || it.orderable === false) return;
          seen.add(id);
          result.push({
            id,
            name: String(it.name || ''),
            price: Number(it.price) || 0,
            emoji: it.emoji || null,
            image: it.imageUrl || it.image || null,
            restaurantId: String(it.restaurantId || it.storeId || ''),
            storeName: it.storeName,
          });
        });
        setExtras(result);
      } catch {
        if (!cancelled) setExtras([]);
      }
    })();
    return () => { cancelled = true; };
  }, [dishTypesKey]);

  // Only the order's own restaurant's items (owner, 5 Nov 2026: "related products are so random"): an extra from
  // another store would start a second order. No match = no section.
  const orderStoreId = checkoutStoreId || String(orderLines.find((i) => !i.isAddOn)?.restaurantId || '');
  const suggestions = useMemo(() => {
    if (isStallOrder || !orderStoreId) return [];
    const inCart = new Set(cart.map((i) => String(i.id)));
    return extras.filter((e) => String(e.restaurantId || '') === orderStoreId && !inCart.has(e.id)).slice(0, 8);
  }, [extras, cart, isStallOrder, orderStoreId]);
  const addOnLines = useMemo(() => orderLines.filter((i) => i.isAddOn), [orderLines]);
  const removeAddOns = () => {
    const keys = new Set(addOnLines.map((l) => l.cartKey));
    setCart((prev) => prev.filter((i) => !keys.has(i.cartKey)));
  };

  const customEstimate = customLines.reduce((acc, i) => acc + (Number(i.price) || 0) * i.quantity, 0);
  const campusLabel = CAMPUSES.find((c) => c.key === campus)?.label || '';

  const deliveryNotes = useMemo(
    () => DELIVERY_INSTRUCTIONS.filter((d) => instructionIds.includes(d.id)).map((d) => d.note),
    [instructionIds]
  );

  // Food orders carry the notes as deliveryInstructions (both partner apps show them), so they are
  // left out of the address there. Mega Basket has no instructions field: keep them in its address.
  const buildDeliveryAddress = (withNotes = false) => {
    const parts = [`${campusLabel} - ${address.trim()}`];
    if (landmark.trim()) parts.push(`Landmark: ${landmark.trim()}`);
    if (withNotes && deliveryNotes.length) parts.push(`Note: ${deliveryNotes.join(', ')}`);
    return parts.join(' · ').slice(0, 480);
  };

  const unavailableFrom = (body: any) => {
    const list = Array.isArray(body?.unavailableItems) ? body.unavailableItems : [];
    // BOOKING_ONLY_ITEMS: services (print, laundry, …) that must be booked, not ordered
    const bookingOnly = Array.isArray(body?.bookingOnlyItems) ? body.bookingOnlyItems : [];
    return {
      ids: list.map((u: any) => String(u?.id || '')).filter(Boolean),
      names: [...list.map((u: any) => String(u?.name || '')), ...bookingOnly.map((n: any) => String(n || ''))].filter(Boolean),
    };
  };

  const offerRemoveUnavailable = (message: string, body: any) => {
    const { ids, names } = unavailableFrom(body);
    Alert.alert('Some items are unavailable', message, [
      { text: 'Keep editing', style: 'cancel' },
      ...(ids.length || names.length
        ? [{ text: 'Remove them', style: 'destructive' as const, onPress: () => removeItems({ ids, names }) }]
        : []),
    ]);
  };

  /** OPTION_INVALID: a weight / flavour pick is missing or no longer offered. Retrying gives the same answer. */
  const chooseOptionsAgain = (body: any) => {
    const id = body?.menuItemId ? String(body.menuItemId) : null;
    if (id) {
      removeItems({ ids: [id] });
      router.push(`/products/${id}` as any);
    } else goHome(router, '/(tabs)/basket');
  };
  const offerChooseOptions = (message: string, body: any) => {
    Alert.alert('Choose again', message || 'One item needs its options chosen again.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Choose again', onPress: () => chooseOptionsAgain(body) },
    ]);
  };

  const offerRemoveStallAddOns = (message: string) => {
    Alert.alert('Remove add-ons', message || `Add-ons can't be added to a ${stallName} order.`, [
      { text: 'Keep editing', style: 'cancel' },
      ...(addOnLines.length ? [{ text: 'Remove add-ons', style: 'destructive' as const, onPress: removeAddOns }] : []),
    ]);
  };

  const canPlace = !placing && !isClosed && !!user && !!campus && address.trim().length >= 3 &&
    (hasOrder ? (!!quote && !quoteLoading) : hasCustom);
  // One short line under the Place order button saying what is still missing (the button still explains on tap).
  const placeHint = placing || canPlace
    ? ''
    : isClosed
      ? 'Ordering is closed for the night.'
      : !campus
        ? 'Pick your college to continue.'
        : address.trim().length < 3
          ? 'Add your hostel block and room to continue.'
          : hasOrder && quoteLoading
            ? 'Updating your bill…'
            : hasOrder && !quote && quoteError
              ? 'Your bill needs attention above.'
              : '';

  // Store name for error copy (a stall's own name, or the store the basket is from).
  const errorStoreName = isStallOrder
    ? stallName
    : (quote?.store?.name || orderLines.find((i) => !i.isAddOn)?.restaurantName || 'This store');

  /** One checkout attempt = this basket, payment, coupon and address (the bill is checked by the server). */
  const attemptSig = JSON.stringify([
    orderLines.map(toOrderLine),
    customLines.map((i) => [i.id, i.name, i.quantity, i.price]),
    isStallOrder ? 'COD' : paymentMethod,
    isStallOrder ? null : couponCode,
    doorDelivery,
    campus,
    address.trim(),
    landmark.trim(),
    deliveryNotes,
    selectedSlot ? selectedSlot.id : null,
  ]);
  const liveSigRef = useRef(attemptSig);
  liveSigRef.current = attemptSig;

  const buildSnapshot = (): OrderSnapshot | null => {
    if (!campus) return null;
    return {
      sig: attemptSig,
      orderLines,
      customLines,
      paymentMethod: isStallOrder ? 'COD' : paymentMethod,
      couponCode: isStallOrder ? null : couponCode,
      doorDelivery: doorDeliveryOn,
      isStallOrder,
      stallName,
      expectedTotal: hasOrder && quote ? quote.finalPrice : null,
      campus,
      deliveryAddress: buildDeliveryAddress(),
      basketAddress: buildDeliveryAddress(true),
      deliveryNotes,
      deliverySlot: selectedSlot ? selectedSlot.id : null,
      slotLabel: selectedSlot ? selectedSlot.label : null,
    };
  };

  /**
   * The last order request timed out: did it reach the server? Its Idempotency-Key is stored on the
   * order, so a match in recent orders means it was placed. 'unknown' = could not check.
   */
  const findSettledAttempt = async (attempt: UnsettledAttempt): Promise<string | null | 'unknown'> => {
    try {
      const res = await apiFetch(ENDPOINTS.myOrders);
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data)) return 'unknown';
      const hit = data.find((o: any) => o && (
        (o.idempotencyKey && o.idempotencyKey === attempt.key) ||
        (!('idempotencyKey' in o) && new Date(o.createdAt).getTime() >= attempt.startedAt - 5000)
      ));
      return hit ? String(hit._id || hit.id) : null;
    } catch {
      return 'unknown';
    }
  };

  // After a successful order (owner, 10 Nov 2026: "navigate to home screen instead of basket"): checkout closes, Home is
  // the tab underneath, and tracking (or the shopping list) opens on top, so Back from tracking lands on Home. The
  // other shops stay in the basket.
  const showAfterOrder = (path: string) => {
    try { if (router.canDismiss()) router.dismissAll(); } catch { /* nothing to dismiss */ }
    router.navigate('/(tabs)' as any);
    router.push(path as any);
  };

  const goToPlacedOrder = (orderId: string, cartKeys: string[]) => {
    const keys = new Set(cartKeys);
    setCart((prev) => prev.filter((i) => !keys.has(i.cartKey)));
    refreshUser().catch(() => {});
    showAfterOrder(`/tracking/${orderId}`);
  };

  const handlePlaceOrder = async () => {
    if (placingRef.current || confirmOpenRef.current) return;
    if (cart.length === 0) {
      Alert.alert('Your basket is empty', 'Add an item to your basket first.');
      return;
    }
    if (isClosed) {
      Alert.alert('Closed for the night', closedMessage);
      return;
    }
    if (!campus) {
      scrollToSection('college');
      Alert.alert('Pick your college', 'Choose the college we should deliver to.');
      return;
    }
    if (address.trim().length < 3) {
      setAddressTouched(true);
      scrollToSection('college');
      Alert.alert('Where should we deliver?', `Add your hostel block and room number (e.g. Ganga, Room 304). ${isStallOrder ? stallName : 'The rider'} calls you at your hostel gate.`, [
        { text: 'OK', onPress: () => addressRef.current?.focus() },
      ]);
      return;
    }
    if (slotsOn && !selectedSlot) {
      scrollToSection('slot');
      Alert.alert('Pick a delivery slot', 'Choose when we should deliver your order.');
      return;
    }
    if (hasOrder && (!quote || quoteLoading)) {
      if (quoteLoading) Alert.alert('One moment', 'We are updating your bill. Try again in a second.');
      else if (quoteError?.code === 'ITEMS_UNAVAILABLE' || quoteError?.code === 'BOOKING_ONLY_ITEMS') offerRemoveUnavailable(quoteError.message, quoteError.body);
      else if (quoteError?.code === 'ADDONS_NOT_FOR_STALL') offerRemoveStallAddOns(quoteError.message);
      else if (quoteError?.code === 'OPTION_INVALID') offerChooseOptions(quoteError.message, quoteError.body);
      else if (quoteError && stallErrorMessage(quoteError.code, quoteError.message, errorStoreName)) {
        const m = stallErrorMessage(quoteError.code, quoteError.message, errorStoreName)!;
        Alert.alert(m.title, m.message);
      }
      // College rules (pick your college / a store at your college): retrying gives the same answer.
      else if (quoteError && COLLEGE_CODES.includes(String(quoteError.code))) Alert.alert('Not available at your college', quoteError.message);
      else if (quoteError) Alert.alert("We couldn't calculate your bill", quoteError.message, [{ text: 'OK', style: 'cancel' }, { text: 'Retry', onPress: refreshQuote }]);
      return;
    }

    // An earlier request timed out: look for it before placing anything again.
    const pending = attemptRef.current;
    if (pending && hasOrder) {
      confirmOpenRef.current = true;
      setPlacing(true);
      const found = await findSettledAttempt(pending);
      confirmOpenRef.current = false;
      if (mountedRef.current) setPlacing(false);
      if (found === 'unknown') {
        Alert.alert('Connection problem', `${friendlyNetworkMessage} We need to check whether your last order went through before placing another.`);
        return;
      }
      if (found) {
        attemptRef.current = null;
        Alert.alert('Your order went through', 'Your earlier order was placed. Opening it now.', [
          { text: 'View order', onPress: () => goToPlacedOrder(found, pending.cartKeys) },
        ], { cancelable: false });
        return;
      }
      // Not placed: a changed basket is a new attempt; the same basket keeps the key (the server dedupes).
      if (pending.sig !== attemptSig) attemptRef.current = null;
    }

    const snap = buildSnapshot();
    if (!snap) return;

    const lines: string[] = [];
    if (hasOrder && quote) {
      const n = snap.orderLines.reduce((a, i) => a + i.quantity, 0);
      lines.push(`${plural(n, 'item')} from ${quote.store?.name || 'your store'} · ${formatINR(quote.finalPrice)}`);
      lines.push(snap.isStallOrder
        ? `Payment: ${stallPayCopy(stallName)} (${stallName} delivers it, no ZenWe rider)`
        : `Payment: ${snap.paymentMethod === 'Wallet' ? 'ZenWe Wallet' : 'Cash on Delivery'}`);
    }
    if (hasCustom) {
      lines.push(`Shopping list (${customLines.length}) · est. ${formatINR(customEstimate)} + fees, cash on delivery`);
    }
    lines.push(`Deliver to: ${campusLabel} - ${address.trim()}`);
    if (snap.slotLabel) lines.push(`Delivery: ${snap.slotLabel}`);

    confirmOpenRef.current = true;
    const release = () => { confirmOpenRef.current = false; };
    Alert.alert('Confirm your order', lines.join('\n'), [
      { text: 'Edit', style: 'cancel', onPress: release },
      {
        text: 'Place order',
        onPress: () => {
          release();
          // The basket, payment or bill changed while the dialog was open: show the new one first.
          const latestTotal = quoteRef.current ? quoteRef.current.finalPrice : null;
          if (liveSigRef.current !== snap.sig || (snap.expectedTotal !== null && latestTotal !== snap.expectedTotal)) {
            Alert.alert('Your basket changed', 'Check your updated basket and bill, then tap Place order again.');
            return;
          }
          executeOrderPlacement(snap);
        },
      },
    ], { cancelable: true, onDismiss: release });
  };

  /** The bill moved between the confirm dialog and the server (price / fee / coupon change). */
  const confirmNewPrice = (snap: OrderSnapshot, message: string, fresh: any) => {
    const newTotal = fresh && typeof fresh.finalPrice === 'number' ? fresh.finalPrice : null;
    if (newTotal === null) {
      Alert.alert('Your bill changed', `${message} Check the updated bill and tap Place order again.`);
      return;
    }
    if (snap.paymentMethod === 'Wallet' && fresh.canPayWithWallet === false) {
      Alert.alert('Your bill changed', `${message} Your Wallet balance does not cover the new total. Pay with cash instead.`, [
        { text: 'OK', style: 'cancel' },
        { text: 'Pay cash instead', onPress: () => setPaymentMethod('COD') },
      ]);
      return;
    }
    confirmOpenRef.current = true;
    const release = () => { confirmOpenRef.current = false; };
    Alert.alert('Your bill changed', message, [
      { text: 'Edit', style: 'cancel', onPress: release },
      {
        text: `Place for ${formatINR(newTotal)}`,
        onPress: () => {
          release();
          if (liveSigRef.current !== snap.sig) {
            Alert.alert('Your basket changed', 'Check your updated basket and bill, then tap Place order again.');
            return;
          }
          executeOrderPlacement({ ...snap, expectedTotal: newTotal });
        },
      },
    ], { cancelable: true, onDismiss: release });
  };

  const executeOrderPlacement = async (snap: OrderSnapshot) => {
    if (placingRef.current) return;
    placingRef.current = true;
    setPlacing(true);
    const { orderLines: lines, customLines: listLines, stallName: snapStall } = snap;
    let placedOrderId: string | null = null;
    let placedBasket = false;
    let navigateTo: string | null = null;

    try {
      // 1. The food / store order — priced and charged by the server
      if (lines.length > 0) {
        // Same basket as an unsettled attempt -> same key, so the server returns that order instead of a second one.
        if (!attemptRef.current || attemptRef.current.sig !== snap.sig) {
          attemptRef.current = { sig: snap.sig, key: newIdempotencyKey(), startedAt: Date.now(), cartKeys: lines.map((l) => l.cartKey) };
        }
        const key = attemptRef.current.key;
        let res: Response;
        try {
          res = await apiFetch(ENDPOINTS.placeOrder, {
            method: 'POST',
            headers: { 'Idempotency-Key': key },
            body: JSON.stringify({
              items: lines.map(toOrderLine),
              paymentMethod: snap.paymentMethod,
              deliveryAddress: snap.deliveryAddress,
              campus: snap.campus,
              // Slot id from the picker; 'ASAP' only when the server runs without slots (it then assigns none).
              deliverySlot: snap.deliverySlot || 'ASAP',
              ...(snap.deliveryNotes.length ? { deliveryInstructions: snap.deliveryNotes } : {}),
              idempotencyKey: key,
              ...(snap.couponCode ? { couponCode: snap.couponCode } : {}),
              ...(snap.doorDelivery ? { doorDelivery: true } : {}),
              ...(snap.expectedTotal !== null ? { expectedTotal: snap.expectedTotal } : {}),
            }),
          });
        } catch {
          // Outcome unknown: the attempt (and its key) stays, and the next tap checks Orders first.
          Alert.alert('Connection problem', `${friendlyNetworkMessage} If your order went through, it will show up in Orders.`);
          return;
        }
        const data = await res.json().catch(() => null);
        const code = data?.code;
        // A gateway / proxy error (502 / 503 / 504 HTML page, no JSON) is NOT an answer from our server: the order may
        // have gone through. Keep the attempt and its key (the next tap checks Orders first, and the same key makes
        // the server return that order instead of placing a second one - a double Wallet charge otherwise).
        if (!data && res.status >= 500) {
          Alert.alert('Connection problem', `${friendlyNetworkMessage} If your order went through, it will show up in Orders.`);
          return;
        }
        // Our server answered: the attempt is settled, except "still being placed" (same key in flight).
        if (code !== 'ORDER_IN_PROGRESS') attemptRef.current = null;
        if (res.ok && data && (data._id || data.id)) {
          placedOrderId = String(data._id || data.id);
          const placedKeys = new Set(lines.map((l) => l.cartKey));
          setCart((prev) => prev.filter((i) => !placedKeys.has(i.cartKey)));
        } else {
          const message = (data && typeof data.message === 'string' && data.message) || 'We could not place your order. Please try again.';
          if (code === 'PRICE_CHANGED') {
            refreshQuote();
            confirmNewPrice(snap, message, data?.quote);
            return;
          }
          if (code === 'SLOT_CLOSED') {
            // The slot closed while the customer was checking out: fresh slots, the next open one picked.
            refreshQuote();
            if (data?.nextSlot?.id) setSlotId(String(data.nextSlot.id));
            setSlotNote(data?.nextSlot?.label ? `Booking for that slot has closed. We picked ${data.nextSlot.label} instead.` : 'Booking for that slot has closed. Pick another slot.');
            Alert.alert('That slot has closed', `${message} Check the delivery slot and tap Place order again.`);
            return;
          }
          if (code === 'ITEMS_UNAVAILABLE' || code === 'BOOKING_ONLY_ITEMS') offerRemoveUnavailable(message, data);
          else if (code === 'OPTION_INVALID') offerChooseOptions(message, data);
          else if (code === 'STALL_COD_ONLY') {
            setPaymentMethod('COD');
            Alert.alert('Cash only', `${message} Payment is now set to cash. Tap Place order again.`);
          } else if (code === 'COUPON_NOT_FOR_STALL') {
            setCouponCode(null);
            Alert.alert('Coupon removed', `Coupons can't be used on ${snapStall} orders, so we removed it. Tap Place order again.`);
          } else if (code === 'ADDONS_NOT_FOR_STALL') {
            offerRemoveStallAddOns(message);
          } else if (stallErrorMessage(code, message, errorStoreName)) {
            const m = stallErrorMessage(code, message, errorStoreName)!;
            Alert.alert(m.title, m.message);
          } else if (code === 'INSUFFICIENT_WALLET') {
            Alert.alert('Not enough Wallet balance', message, [
              { text: 'OK', style: 'cancel' },
              { text: 'Pay cash instead', onPress: () => setPaymentMethod('COD') },
            ]);
          } else if (code === 'COUPON_INVALID') {
            setCouponCode(null);
            Alert.alert('Coupon not applied', message);
          } else if (code === 'ORDERING_CLOSED') {
            refreshServiceability();
            Alert.alert('Closed for the night', message);
          } else if (code === 'ORDER_IN_PROGRESS') {
            Alert.alert('Almost there', message);
          } else {
            Alert.alert('Order not placed', message);
          }
          refreshQuote();
          return;
        }
      }

      // 2. Mega Basket shopping list (free-text requests a rider buys for you; cash on delivery)
      if (listLines.length > 0) {
        const basketBody = {
          items: listLines.map((i) => ({
            name: String(i.name || '').replace(/^\[Custom Request\]\s*/i, ''),
            quantity: i.quantity,
            unit: 'pcs',
            priceEstimated: Number(i.price) || 0,
          })),
          deliveryAddress: snap.basketAddress,
          paymentMethod: 'COD',
          ...(snap.deliverySlot ? { deliverySlot: snap.deliverySlot } : {}),
        };
        const basketSig = JSON.stringify(basketBody);
        if (!basketKeyRef.current || basketKeyRef.current.sig !== basketSig) {
          basketKeyRef.current = { sig: basketSig, key: newIdempotencyKey() };
        }
        const basketKey = basketKeyRef.current.key;
        try {
          const res = await apiFetch(`${API_URL}/api/mega-basket`, {
            method: 'POST',
            headers: { 'Idempotency-Key': basketKey },
            body: JSON.stringify({ ...basketBody, idempotencyKey: basketKey }),
          });
          const data = await res.json().catch(() => null);
          // The server answered: this attempt is settled (409 = the same key is still being processed).
          if (res.status !== 409 && basketKeyRef.current?.key === basketKey) basketKeyRef.current = null;
          if (res.ok) {
            placedBasket = true;
            const keys = new Set(listLines.map((l) => l.cartKey));
            setCart((prev) => prev.filter((i) => !keys.has(i.cartKey)));
          } else if (data?.code === 'SLOT_CLOSED') {
            refreshSlots();
            if (data?.nextSlot?.id) setSlotId(String(data.nextSlot.id));
            setSlotNote(data?.nextSlot?.label ? `Booking for that slot has closed. We picked ${data.nextSlot.label} instead.` : 'Booking for that slot has closed. Pick another slot.');
            Alert.alert(placedOrderId ? 'Order placed, shopping list not sent' : 'That slot has closed',
              placedOrderId ? `${data.message} Your shopping list is still in your basket. Pick a slot and send it again.` : `${data.message} Check the delivery slot and tap Place order again.`);
          } else {
            const message = (data && typeof data.message === 'string' && data.message) || 'We could not send your shopping list.';
            Alert.alert(placedOrderId ? 'Order placed, shopping list not sent' : 'Shopping list not sent',
              placedOrderId ? `${message} Your shopping list is still in your basket — try again from there.` : message);
          }
        } catch {
          // The list may have reached the server before the connection dropped; the same key is reused
          // on retry, but tell the user to check first instead of claiming it was not sent.
          Alert.alert(placedOrderId ? 'Order placed, shopping list not confirmed' : "Couldn't confirm your shopping list",
            `We couldn't confirm whether your shopping list was sent. Check Shopping list → My lists before trying again.${placedOrderId ? ' Your shopping list is still in your basket.' : ''}`);
        }
      }

      if (placedOrderId || placedBasket) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        refreshUser().catch(() => {});
        navigateTo = placedOrderId ? `/tracking/${placedOrderId}` : '/mega-basket?tab=list';
      }
    } finally {
      placingRef.current = false;
      if (mountedRef.current) setPlacing(false);
    }
    // Navigate only after the "placing" lock is released (the back guard would otherwise block it).
    if (navigateTo) {
      showAfterOrder(navigateTo);
    }
  };

  const bg = diet.pageDeep;
  const cardBg = diet.card;
  const txt = colors.text;
  const txtSec = colors.textSecondary;
  const border = colors.border;
  const goldColor = diet.acc;

  const headerStoreName = quote?.store?.name
    || orderLines.find((i) => !i.isAddOn)?.restaurantName
    || (hasCustom ? 'Shopping list' : '');

  const goBack = () => {
    if (placingRef.current) {
      Alert.alert('Placing your order', 'Hang on a moment, we are confirming your order.');
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)' as any);
  };

  const header = (
    <View style={[s.header, { paddingTop: topPad, backgroundColor: diet.top, borderBottomColor: diet.top }]}>
      <TouchableOpacity onPress={goBack} style={[s.backBtn, { backgroundColor: diet.card, borderColor: diet.edge }]} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Back to your basket">
        <Ionicons name="chevron-back" size={20} color={diet.dk} />
      </TouchableOpacity>
      <View style={{ flexShrink: 1, flex: 1 }}>
        <Text style={[s.title, { color: diet.dk }]} accessibilityRole="header" numberOfLines={1}>{BASKET_ORDER_TITLES[basketKind]}</Text>
        {!!headerStoreName && (
          <Text style={{ fontSize: 12, fontWeight: '700', color: diet.dk, opacity: 0.72, marginTop: 1 }} numberOfLines={1}>
            from {headerStoreName}{totalItems > 0 ? ` · ${plural(totalItems, 'item')}` : ''}
          </Text>
        )}
      </View>
    </View>
  );

  // ZenWe section title: a 4px brand accent bar before the words (same signature as Home).
  const sectionHead = (title: string, extra?: React.ReactNode, style?: any) => (
    <View style={[s.sectionHeadRow, style]}>
      <View style={[s.accentBar, { backgroundColor: diet.acc }]} />
      <Text style={[s.sectionTitle, { color: txt, marginBottom: 0, flex: 1 }]} accessibilityRole="header">{title}</Text>
      {extra}
    </View>
  );

  // Guests: sign in first (the bill and the order need an account)
  if (!user) {
    return (
      <View style={[s.container, { backgroundColor: bg }]}>
        {header}
        <View style={s.centerBox}>
          <View style={[s.centerIcon, { backgroundColor: diet.soft, borderColor: diet.line }]}>
            <Ionicons name="lock-closed-outline" size={34} color={diet.acc} />
          </View>
          <Text style={[s.centerTitle, { color: txt }]} accessibilityRole="header">Sign in to check out</Text>
          <Text style={[s.centerSub, { color: txtSec }]}>Your basket is saved. Sign in to see your bill and place the order.</Text>
          <TouchableOpacity style={s.primaryBtn} onPress={() => router.push('/login' as any)} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Sign in">
            <Ionicons name="log-in-outline" size={17} color="#fff" />
            <Text style={s.primaryBtnText}>Sign in</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (cart.length === 0) {
    return (
      <View style={[s.container, { backgroundColor: bg }]}>
        {header}
        <View style={s.centerBox}>
          <View style={[s.centerIcon, { backgroundColor: diet.soft, borderColor: diet.line }]}>
            <Ionicons name="basket-outline" size={34} color={diet.acc} />
          </View>
          <Text style={[s.centerTitle, { color: txt }]} accessibilityRole="header">Nothing to check out here</Text>
          <Text style={[s.centerSub, { color: txtSec }]}>This order is empty. Add something from a place delivering to campus.</Text>
          <TouchableOpacity style={s.primaryBtn} onPress={() => goHome(router)} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Browse stores">
            <Text style={s.primaryBtnText}>Browse stores</Text>
            <Ionicons name="arrow-forward" size={16} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const blocks: string[] = (campus && campusBlocks[campus]) || [];
  // "Save as my hostel & room": offered when the box holds a block + room that differs from the profile.
  const typedHostel = parseHostelAddress(address);
  const hostelSaved = !!typedHostel &&
    cleanBlock((user as any)?.hostelBlock).toLowerCase() === typedHostel.block.toLowerCase() &&
    cleanRoom((user as any)?.roomNumber).toLowerCase() === typedHostel.room.toLowerCase();
  const saveTypedHostel = async () => {
    if (!typedHostel || savingHostel || hostelSaved) return;
    setSavingHostel(true);
    try {
      const updated = await saveHostelToProfile(typedHostel.block, typedHostel.room);
      if (mountedRef.current) setUser(updated);
      Haptics.selectionAsync().catch(() => {});
    } catch (e: any) {
      Alert.alert("Couldn't save", e?.message || 'Please try again.');
    } finally {
      if (mountedRef.current) setSavingHostel(false);
    }
  };
  const typedPlaceSaved = places.some((pl) => placeText(pl).toLowerCase() === address.trim().toLowerCase());
  const saveTypedPlace = async (label: string) => {
    setPickingLabel(false);
    try {
      const next = await addPlace(placeFromText(address, label, typedHostel), !!user);
      if (mountedRef.current) setPlaces(next);
      Haptics.selectionAsync().catch(() => {});
    } catch {
      Alert.alert("Couldn't save", 'Please try again.');
    }
  };
  const confirmRemovePlace = (pl: SavedPlace) => {
    Alert.alert('Remove saved place?', `${pl.label}: ${placeText(pl)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => { const next = await removePlace(pl.id, !!user); if (mountedRef.current) setPlaces(next); } },
    ]);
  };
  const profileBlock = (user as any)?.hostelBlock ? String((user as any).hostelBlock) : null;
  const blockChips = profileBlock && !blocks.includes(profileBlock) ? [profileBlock, ...blocks] : blocks;
  const walletBalance = Number(quote?.walletBalance ?? (user as any)?.walletBalance ?? 0) || 0;
  const walletAllowed = hasOrder && !!quote && quote.canPayWithWallet !== false;
  // Buy-at-store shops (the rider pays the shop) take cash only: say so instead of "not enough balance".
  const storeCodOnly = hasOrder && !!quote && Array.isArray(quote.paymentMethods) && !quote.paymentMethods.includes('Wallet');

  return (
    <KeyboardAvoidingView style={[s.container, { backgroundColor: bg }]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {header}

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[s.scroll, { paddingBottom: 220 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        {isClosed && (
          <View style={[s.noticeCard, { backgroundColor: diet.soft, borderColor: diet.line }]} accessibilityRole="alert">
            <View style={[s.noticeIcon, { backgroundColor: diet.card }]}>
              <Ionicons name="moon-outline" size={17} color={diet.acc} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.noticeTitle, { color: txt }]}>Closed for the night</Text>
              <Text style={[s.noticeSub, { color: txtSec }]}>{closedMessage}</Text>
            </View>
          </View>
        )}

        {/* Campus Selection */}
        <StaggeredSection delay={50} direction="up" onLayout={(e) => { sectionY.current.college = e.nativeEvent.layout.y; }}>
          {sectionHead('Deliver to', campus ? (
            <View style={[s.headTag, { backgroundColor: diet.soft }]}>
              <Ionicons name="school-outline" size={12} color={diet.acc} />
              <Text style={{ fontSize: 11, fontWeight: '800', color: diet.acc }}>{campusLabel}</Text>
            </View>
          ) : null)}
          {!campus && (
            <View style={s.inlineWarn}>
              <Ionicons name="alert-circle-outline" size={14} color={WARN_RED(isDark)} />
              <Text style={[s.helperText, { color: WARN_RED(isDark), marginBottom: 0, flex: 1 }]}>Pick the college we should deliver to.</Text>
            </View>
          )}
          <View style={s.campusRow}>
            {CAMPUSES.map(item => {
              const isActive = campus === item.key;
              const st = campusStatus(item.key);
              const soon = st === 'soon';
              return (
                <DopaminePressable
                  key={item.key}
                  style={[
                    s.campusBtnNew,
                    { backgroundColor: cardBg, borderColor: border },
                    isActive && { borderColor: goldColor, backgroundColor: isDark ? mixHex(diet.card, diet.acc, 0.1) : diet.sel },
                    soon && { opacity: 0.5 },
                  ]}
                  disabled={soon}
                  onPress={() => setCampus(item.key)}
                  sound="click"
                  activeScale={0.95}
                  accessibilityRole="radio"
                  accessibilityLabel={`${item.label}, ${item.sub}${soon ? ', coming soon' : st === 'paused' ? ', ordering paused for now' : ''}`}
                  accessibilityState={{ selected: isActive, checked: isActive, disabled: soon }}
                >
                  <Ionicons name="school-outline" size={18} color={isActive ? goldColor : txtSec} style={{ marginBottom: 4 }} />
                  <Text style={[s.campusLabelNew, { color: isActive ? goldColor : txt }]}>{item.label}</Text>
                  <Text style={[s.campusSubLabelNew, { color: st === 'paused' ? WARN_RED(isDark) : txtSec }]} numberOfLines={2}>{soon ? 'Coming soon' : st === 'paused' ? 'Ordering paused' : item.sub}</Text>
                  {isActive && (
                    // The bounce wrapper itself sits in the top-right corner (it was in the text flow, so the tick
                    // landed on the second line of "SRM University AP").
                    <BounceIn delay={0} style={s.activeCheckWrap}>
                      <View style={[s.activeCheckBadge, { backgroundColor: dFill }]}>
                        <Ionicons name="checkmark" size={12} color="#fff" />
                      </View>
                    </BounceIn>
                  )}
                </DopaminePressable>
              );
            })}
          </View>

          {/* Saved places: one tap fills the address; long press removes */}
          {!isAmrita && places.length > 0 && (
            <Text style={[s.caption, { color: txtSec }]}>Saved places · long press to remove</Text>
          )}
          {!isAmrita && places.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
              {places.map((pl) => {
                const text = placeText(pl);
                const isSelected = text.toLowerCase() === address.trim().toLowerCase();
                return (
                  <DopaminePressable
                    key={pl.id}
                    accessibilityRole="radio"
                    accessibilityLabel={`${pl.label}, ${text}`}
                    accessibilityHint="Long press to remove"
                    accessibilityState={{ selected: isSelected, checked: isSelected }}
                    style={[s.placeChip, {
                      backgroundColor: isSelected ? dFill : cardBg,
                      borderColor: isSelected ? dFill : border,
                    }]}
                    onPress={() => setAddress(text)}
                    onLongPress={() => confirmRemovePlace(pl)}
                  >
                    <Ionicons name={PLACE_ICON[pl.label] || 'location-outline'} size={14} color={isSelected ? '#FFF' : goldColor} />
                    <View style={{ maxWidth: 170 }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: isSelected ? '#FFF' : txt }} numberOfLines={1}>{pl.label}</Text>
                      <Text style={{ fontSize: 11, fontWeight: '400', color: isSelected ? 'rgba(255,255,255,0.85)' : txtSec }} numberOfLines={1}>{text}</Text>
                    </View>
                  </DopaminePressable>
                );
              })}
            </ScrollView>
          )}

          {isAmrita ? (
            <View style={[s.input, { backgroundColor: cardBg, borderColor: goldColor, flexDirection: 'row', alignItems: 'center', gap: 10 }]} accessible accessibilityLabel={`Deliver to ${AMRITA_DROP}. The rider calls you when they arrive.`}>
              <View style={[s.fieldIcon, { backgroundColor: diet.soft }]}>
                <Ionicons name="location" size={15} color={goldColor} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: txt }}>{AMRITA_DROP}</Text>
                <Text style={{ fontSize: 12, fontWeight: '600', color: txtSec, marginTop: 2 }}>The drop point for Amrita. The rider calls you when they arrive.</Text>
              </View>
            </View>
          ) : (<>
          <Text style={[s.fieldLabel, { color: txtSec }]}>Hostel block and room</Text>
          <View style={s.inputWrap}>
            <TextInput
              ref={addressRef}
              style={[s.input, s.inputWithClear, {
                backgroundColor: cardBg,
                color: txt,
                borderColor: focusedField === 'address'
                  ? goldColor
                  : addressTouched && address.trim().length < 3 ? 'rgba(239,68,68,0.6)' : border,
              }]}
              placeholder="e.g. Ganga, Room 304"
              placeholderTextColor={txtSec}
              value={address}
              onChangeText={setAddress}
              onFocus={() => setFocusedField('address')}
              onBlur={() => { setFocusedField(null); setAddressTouched(true); }}
              maxLength={200}
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => landmarkRef.current?.focus()}
              accessibilityLabel="Hostel block and room number"
              accessibilityHint="The rider calls you at your hostel gate"
            />
            {address.length > 0 && (
              <TouchableOpacity
                style={s.clearField}
                onPress={() => { setAddress(''); addressRef.current?.focus(); }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Clear the address"
              >
                <Ionicons name="close-circle" size={18} color={txtSec} />
              </TouchableOpacity>
            )}
          </View>
          {addressTouched && address.trim().length < 3 ? (
            <View style={[s.inlineWarn, { marginTop: -4 }]}>
              <Ionicons name="alert-circle-outline" size={14} color={WARN_RED(isDark)} />
              <Text style={[s.helperText, { color: WARN_RED(isDark), marginBottom: 0, flex: 1 }]}>Add your hostel block and room number.</Text>
            </View>
          ) : (
            <View style={[s.inlineWarn, { marginTop: -4 }]}>
              <Ionicons name="call-outline" size={13} color={txtSec} />
              <Text style={[s.helperText, { color: txtSec, marginBottom: 0, flex: 1 }]}>
                {isStallOrder ? `${stallName} calls you at your hostel gate.` : doorDeliveryOn ? 'Door delivery: the rider brings it to your room door.' : 'The rider calls you at your hostel gate.'}
              </Text>
            </View>
          )}
          {typedHostel && (
            <TouchableOpacity
              onPress={saveTypedHostel}
              disabled={hostelSaved || savingHostel}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: hostelSaved, busy: savingHostel }}
              accessibilityLabel="Save as my hostel and room"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2, marginBottom: 10, alignSelf: 'flex-start', paddingVertical: 6 }}
              hitSlop={{ top: 4, bottom: 4, right: 8 }}
            >
              <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: hostelSaved ? SAVE_GREEN(isDark) : border, backgroundColor: hostelSaved ? SAVE_GREEN(isDark) : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {savingHostel ? <ActivityIndicator size="small" color={txt} style={{ transform: [{ scale: 0.7 }] }} /> : hostelSaved ? <SymbolIcon name="checkmark" style={{ color: '#fff', fontSize: 12, fontWeight: '700' }} /> : null}
              </View>
              <Text style={{ fontSize: 12, fontWeight: '700', color: hostelSaved ? SAVE_GREEN(isDark) : txtSec }}>
                {hostelSaved ? 'Saved as my hostel & room' : 'Save as my hostel & room'}
              </Text>
            </TouchableOpacity>
          )}
          {/* Save the typed address as a labelled place (Hostel, Library...) */}
          {address.trim().length >= 3 && !typedPlaceSaved && (
            pickingLabel ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: -4, marginBottom: 10 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: txtSec, marginRight: 2 }}>Save as</Text>
                {PLACE_LABELS.map((label) => (
                  <TouchableOpacity
                    key={label}
                    onPress={() => saveTypedPlace(label)}
                    style={[s.blockChip, { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: cardBg, borderColor: border }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Save this address as ${label}`}
                  >
                    <Ionicons name={PLACE_ICON[label]} size={12} color={goldColor} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: txt }}>{label}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity onPress={() => setPickingLabel(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Cancel saving this place">
                  <Text style={{ fontSize: 12, fontWeight: '700', color: txtSec, marginLeft: 4 }}>Cancel</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setPickingLabel(true)}
                hitSlop={{ top: 4, bottom: 4, right: 8 }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -4, marginBottom: 10, alignSelf: 'flex-start', paddingVertical: 6 }}
                accessibilityRole="button"
                accessibilityLabel="Save this address as a place"
              >
                <Ionicons name="bookmark-outline" size={14} color={goldColor} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: goldColor }}>Save this place for next time</Text>
              </TouchableOpacity>
            )
          )}
          {blockChips.length > 0 && (
            <Text style={[s.caption, { color: txtSec }]}>Pick your block</Text>
          )}
          {blockChips.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {blockChips.map((block) => {
                const isSelected = address.toLowerCase().startsWith(block.toLowerCase());
                return (
                  <DopaminePressable
                    key={block}
                    accessibilityRole="radio"
                    accessibilityLabel={`Hostel block ${block}`}
                    accessibilityState={{ selected: isSelected, checked: isSelected }}
                    style={[s.blockChip, {
                      backgroundColor: isSelected ? dFill : cardBg,
                      borderColor: isSelected ? dFill : border,
                    }]}
                    onPress={() => {
                      const roomMatch = address.match(/(?:room\s*#?\s*|#\s*)(\w+)/i) || address.match(/\b(\d{3,4})\b/);
                      const roomPart = roomMatch ? `Room ${roomMatch[1]}` : '';
                      if (isSelected) setAddress(roomPart);
                      else setAddress(roomPart ? `${block}, ${roomPart}` : `${block}, Room `);
                    }}
                    sound="click"
                    activeScale={0.92}
                  >
                    {isSelected && <Ionicons name="checkmark" size={12} color="#FFFFFF" />}
                    <Text style={{ fontSize: 12, fontWeight: '700', color: isSelected ? '#FFFFFF' : txt, letterSpacing: 0.2 }}>
                      {block}
                    </Text>
                  </DopaminePressable>
                );
              })}
            </View>
          )}
          </>)}
          <Text style={[s.fieldLabel, { color: txtSec }]}>Landmark or note <Text style={{ fontWeight: '600' }}>(optional)</Text></Text>
          <TextInput
            ref={landmarkRef}
            returnKeyType="done"
            style={[s.input, { backgroundColor: cardBg, color: txt, borderColor: focusedField === 'landmark' ? goldColor : border }]}
            placeholder={isStallOrder ? `Anything ${stallName} should know` : 'e.g. near the mess, blue gate'}
            placeholderTextColor={txtSec}
            value={landmark}
            onChangeText={setLandmark}
            onFocus={() => setFocusedField('landmark')}
            onBlur={() => setFocusedField(null)}
            maxLength={120}
            accessibilityLabel={isStallOrder ? `Landmark or note for ${stallName}, optional` : 'Landmark or note for the rider, optional'}
          />
          {deliveryNotes.length > 0 && (
            <View style={[s.notesRow, { backgroundColor: diet.soft, borderColor: diet.line }]} accessible accessibilityLabel={`${isStallOrder ? 'Note for the stall' : 'Rider note'}: ${deliveryNotes.join(', ')}`}>
              <Ionicons name="chatbubble-ellipses-outline" size={14} color={diet.acc} />
              <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: txt, lineHeight: 17 }}>
                <Text style={{ color: diet.acc }}>{isStallOrder ? 'Note for the stall' : 'Rider note'}: </Text>{deliveryNotes.join(', ')}
              </Text>
            </View>
          )}
        </StaggeredSection>

        {/* Pairs Well With Your Order (catalogue add-ons) */}
        {hasOrder && suggestions.length > 0 && (
          <StaggeredSection delay={130} direction="up">
            <View style={{ marginTop: 24 }}>
              {sectionHead('Pairs well with your order', null, { marginBottom: 10 })}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.extrasScroll}>
                {suggestions.map(extra => (
                  <TouchableOpacity
                    key={extra.id}
                    style={[s.extraCard, { backgroundColor: cardBg, borderColor: diet.edge }]}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${extra.name}, ${formatINR(extra.price)}`}
                    onPress={() => {
                      const added = addToCart({
                        id: extra.id,
                        name: extra.name,
                        price: extra.price,
                        image: extra.image || '',
                        restaurantId: extra.restaurantId,
                        restaurantName: extra.storeName || 'Add-ons',
                        isAddOn: true,
                        basket: basketKind,
                        ...(checkoutStoreId ? { forStoreId: checkoutStoreId } : {}),
                      });
                      if (added) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    }}
                  >
                    {/* The item's own photo when the catalogue has one, else its emoji, else a plain add mark. */}
                    {extra.image ? (
                      <SafeImage source={{ uri: extra.image }} style={[s.extraImg, { backgroundColor: diet.soft }]} />
                    ) : (
                      <View style={[s.extraImg, { backgroundColor: diet.soft, alignItems: 'center', justifyContent: 'center' }]}>
                        {extra.emoji
                          ? <Text style={{ fontSize: 26 }}>{extra.emoji}</Text>
                          : <Ionicons name="add-circle-outline" size={24} color={diet.acc} />}
                      </View>
                    )}
                    <Text style={[s.extraName, { color: txt }]} numberOfLines={2}>{extra.name}</Text>
                    <Text style={[s.extraPrice, { color: diet.acc }]}>{formatINR(extra.price)}</Text>
                    <View style={[s.extraAddBtn, { backgroundColor: dFill }]}>
                      <Ionicons name="add" size={13} color="#fff" />
                      <Text style={s.extraAddText}>Add</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </StaggeredSection>
        )}

        {/* Stall order: how it works (+ leftover add-ons to remove) */}
        {isStallOrder && (
          <View style={[s.noticeCard, { marginTop: 20, alignItems: 'flex-start', backgroundColor: isDark ? 'rgba(249,115,22,0.10)' : 'rgba(249,115,22,0.07)', borderColor: 'rgba(249,115,22,0.3)' }]}>
            <View style={[s.noticeIcon, { backgroundColor: isDark ? 'rgba(249,115,22,0.18)' : '#FFFFFF' }]}>
              <Ionicons name="storefront-outline" size={17} color={isDark ? '#FB923C' : '#C2410C'} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.noticeTitle, { color: txt }]}>{stallName} delivers this order</Text>
              <Text style={[s.noticeSub, { color: txtSec }]}>
                {stallPayCopy(stallName)}. No ZenWe rider and no Delivery PIN. Coupons and add-ons don't apply to stall orders.
              </Text>
              {addOnLines.length > 0 && (
                <TouchableOpacity style={[s.smallBtn, { marginTop: 10 }]} onPress={removeAddOns} activeOpacity={0.8} accessibilityRole="button">
                  <Text style={s.smallBtnText}>Remove {plural(addOnLines.length, 'add-on')}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* Coupons */}
        {hasOrder && !isStallOrder && (
          <StaggeredSection delay={210} direction="up">
            <View style={{ marginTop: 24 }}>
              {sectionHead('Your coupons', couponCode ? (
                <TouchableOpacity onPress={() => setCouponCode(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel={`Remove coupon ${couponCode}`}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: diet.acc }}>Remove</Text>
                </TouchableOpacity>
              ) : coupons.length > 1 ? (
                <Text style={{ fontSize: 12, fontWeight: '700', color: txtSec }}>{coupons.length} available</Text>
              ) : null, { marginBottom: 10 })}
              {coupons.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.couponsScroll}>
                  {coupons.map(cpn => {
                    const isActive = couponCode === cpn.code;
                    const typeText = cpn.label || (cpn.type === 'FREEDEL' ? 'Free delivery' : 'Discount');
                    const expiryText = typeof cpn.expiresInDays === 'number'
                      ? (cpn.expiresInDays <= 0 ? 'Expires today' : `Expires in ${plural(cpn.expiresInDays, 'day')}`)
                      : '';
                    const expiringSoon = typeof cpn.expiresInDays === 'number' && cpn.expiresInDays <= 2;
                    return (
                      <TouchableOpacity
                        key={cpn.id || cpn.code}
                        style={[s.couponCard, { backgroundColor: isActive ? (isDark ? mixHex(diet.card, diet.acc, 0.1) : diet.sel) : cardBg, borderColor: isActive ? diet.acc : diet.edge }, isActive && { borderWidth: 1.5 }]}
                        onPress={() => { Haptics.selectionAsync().catch(() => {}); setCouponCode(isActive ? null : cpn.code); }}
                        activeOpacity={0.85}
                        accessibilityRole="checkbox"
                        accessibilityLabel={`Coupon ${cpn.code}, ${typeText}${expiryText ? `, ${expiryText.toLowerCase()}` : ''}`}
                        accessibilityState={{ checked: isActive, busy: isActive && quoteLoading }}
                      >
                        {/* Coupon-ticket notches (ZenWe offer badge): two half circles cut from the card's sides. */}
                        <View style={[s.ticketNotch, { left: -7, backgroundColor: bg, borderColor: isActive ? diet.acc : diet.edge }]} />
                        <View style={[s.ticketNotch, { right: -7, backgroundColor: bg, borderColor: isActive ? diet.acc : diet.edge }]} />
                        <View style={[s.couponIcon, { backgroundColor: diet.soft }]}>
                          <Ionicons name={cpn.type === 'FREEDEL' ? 'bicycle-outline' : 'pricetag-outline'} size={17} color={diet.acc} />
                        </View>
                        <Text style={[s.couponCode, { color: txt }]} numberOfLines={1}>{cpn.code}</Text>
                        <Text style={[s.couponType, { color: txtSec }]} numberOfLines={2}>{typeText}</Text>
                        <View style={[s.ticketRule, { borderColor: isActive ? diet.acc : diet.edge }]} />
                        {isActive ? (
                          <View style={s.couponFoot}>
                            {quoteLoading
                              ? <ActivityIndicator size="small" color={diet.acc} style={{ transform: [{ scale: 0.7 }] }} />
                              : <Ionicons name="checkmark-circle" size={14} color={diet.acc} />}
                            <Text style={[s.activeIndicator, { color: diet.acc }]}>{quoteLoading ? 'Applying…' : 'Applied'}</Text>
                          </View>
                        ) : (
                          <Text style={[s.couponType, { color: expiringSoon ? diet.acc : txtSec, fontWeight: expiringSoon ? '800' : '600' }]} numberOfLines={1}>
                            {expiryText || 'Tap to apply'}
                          </Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              ) : (
                <TouchableOpacity style={[s.emptyCoupons, { backgroundColor: cardBg, borderColor: diet.edge }]} onPress={() => router.push('/rewards' as any)} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="No coupons yet. Open Rewards">
                  <View style={[s.couponIcon, { backgroundColor: diet.soft, marginBottom: 6 }]}>
                    <Ionicons name="gift-outline" size={17} color={diet.acc} />
                  </View>
                  <Text style={[s.emptyCouponsText, { color: txt }]}>No coupons yet</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Text style={[s.emptyCouponsSub, { color: diet.acc }]}>Spin the wheel in Rewards to win one</Text><SymbolIcon name="chevron-forward" style={[s.emptyCouponsSub, { color: diet.acc }]} scale={1} /></View>
                </TouchableOpacity>
              )}
            </View>
          </StaggeredSection>
        )}

        {/* Delivery slot: Today / Tomorrow (server slots; picking one is required) */}
        {(slotsOn || (hasCustom && !hasOrder && listSlotsLoading)) && (
          <StaggeredSection delay={260} direction="up" onLayout={(e) => { sectionY.current.slot = e.nativeEvent.layout.y; }}>
            <View style={{ marginTop: 24 }}>
              <DeliverySlotPicker
                info={slotsOn ? slotInfo : null}
                selectedId={selectedSlot ? selectedSlot.id : null}
                onSelect={(id) => { setSlotId(id); setSlotNote(null); Haptics.selectionAsync().catch(() => {}); }}
                loading={hasOrder ? quoteLoading : listSlotsLoading}
                note={slotNote}
              />
            </View>
          </StaggeredSection>
        )}

        {/* Payment: Cash on Delivery or Wallet */}
        <StaggeredSection delay={290} direction="up">
          {sectionHead('Payment method', null, { marginTop: 24, marginBottom: 4 })}
          <Text style={[s.sectionSub, { color: txtSec }]}>
            {isStallOrder ? 'Stall orders are paid in cash.' : 'Cash on delivery or your ZenWe Wallet. No card details needed.'}
          </Text>
          <View style={s.payRowNew}>
            {(isStallOrder ? [
              { key: 'COD' as PayMethod, title: 'Cash on Delivery', desc: stallPayCopy(stallName), icon: 'cash-outline' as IonName, enabled: true },
            ] : [
              { key: 'COD' as PayMethod, title: 'Cash on Delivery', desc: doorDeliveryOn ? 'Pay the rider in cash at your door' : 'Pay the rider in cash at your hostel gate', icon: 'cash-outline' as IonName, enabled: true },
              {
                key: 'Wallet' as PayMethod,
                title: 'ZenWe Wallet',
                desc: storeCodOnly
                  ? 'This store takes cash on delivery only'
                  : walletAllowed
                    ? `Balance ${formatINR(walletBalance)}`
                    // No bill yet (loading, or it failed): "not enough" would be a guess.
                    : !quote
                      ? (quoteError && !quoteLoading ? `Balance ${formatINR(walletBalance)}` : `Balance ${formatINR(walletBalance)} · checking the bill…`)
                      : `Balance ${formatINR(walletBalance)} · not enough for this order`,
                icon: 'wallet-outline' as IonName,
                enabled: walletAllowed,
              },
            ]).map(item => {
              const isActive = paymentMethod === item.key;
              return (
                <DopaminePressable
                  key={item.key}
                  style={[
                    s.payCardNew,
                    { backgroundColor: cardBg, borderColor: border, opacity: item.enabled ? 1 : 0.55 },
                    isActive && { borderColor: diet.acc, backgroundColor: isDark ? mixHex(diet.card, diet.acc, 0.08) : diet.sel }
                  ]}
                  onPress={() => { if (item.enabled) setPaymentMethod(item.key); }}
                  accessibilityRole="radio"
                  accessibilityLabel={`${item.title}. ${item.desc}`}
                  accessibilityState={{ selected: isActive, checked: isActive, disabled: !item.enabled }}
                  disabled={!item.enabled}
                  sound="click"
                  activeScale={0.97}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                      <View style={[s.payIcon, { backgroundColor: isActive ? diet.soft : (isDark ? 'rgba(255,255,255,0.06)' : diet.mute) }]}>
                        <Ionicons name={item.icon} size={20} color={isActive ? diet.acc : txtSec} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[s.payCardTitle, { color: isActive ? diet.acc : txt }]}>{item.title}</Text>
                        <Text style={[s.payCardDesc, { color: txtSec }]}>{item.desc}</Text>
                      </View>
                    </View>
                    <View style={[s.radioOuter, { borderColor: isActive ? diet.acc : border }]}>
                      {isActive && (
                        <BounceIn delay={0}>
                          <View style={[s.radioInner, { backgroundColor: diet.acc }]} />
                        </BounceIn>
                      )}
                    </View>
                  </View>
                </DopaminePressable>
              );
            })}
          </View>
          {hasOrder && hasCustom && paymentMethod === 'Wallet' && (
            <View style={s.inlineWarn}>
              <Ionicons name="information-circle-outline" size={14} color={txtSec} />
              <Text style={[s.helperText, { color: txtSec, marginBottom: 0, flex: 1 }]}>Your shopping list is paid in cash when it arrives.</Text>
            </View>
          )}

          {/* Door delivery (SRM AP only): optional ₹10, the rider brings it to the room door. */}
          {doorDeliveryOffered && (
            <DopaminePressable
              style={[s.payCardNew, { backgroundColor: doorDelivery ? (isDark ? mixHex(diet.card, diet.acc, 0.08) : diet.sel) : cardBg, borderColor: doorDelivery ? goldColor : border, marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }]}
              onPress={() => setDoorDelivery((v) => !v)}
              sound="click"
              activeScale={0.97}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: doorDelivery }}
              accessibilityLabel={`Door delivery, optional, ${formatINR(doorDeliveryPrice)} extra. The rider brings it to your room door instead of the hostel gate.`}
            >
              <View style={[s.payIcon, { backgroundColor: diet.soft }]}>
                <Ionicons name="home-outline" size={19} color={goldColor} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: txt }}>Door delivery <Text style={{ fontWeight: '600', color: txtSec }}>(optional)</Text></Text>
                <Text style={{ fontSize: 12, color: txtSec, marginTop: 2, lineHeight: 16 }}>Rider brings it to your room door instead of the hostel gate.</Text>
              </View>
              <View style={[s.pricePill, { backgroundColor: doorDelivery ? dFill : diet.soft }]}>
                <Text style={{ fontSize: 12, fontWeight: '900', color: doorDelivery ? '#fff' : diet.acc, fontVariant: ['tabular-nums'] }}>+{formatINR(doorDeliveryPrice)}</Text>
              </View>
              <Ionicons name={doorDelivery ? 'checkbox' : 'square-outline'} size={22} color={doorDelivery ? goldColor : txtSec} />
            </DopaminePressable>
          )}
        </StaggeredSection>

        {/* Bill (from the server quote — exactly what you will be charged) */}
        <StaggeredSection delay={370} direction="up">
          <View style={[s.billCard, { backgroundColor: cardBg, borderColor: diet.edge, borderWidth: 1, marginTop: 24 }]}>
            {sectionHead('Bill summary', hasOrder && quote && quoteLoading ? (
              <Text style={{ fontSize: 11, fontWeight: '700', color: txtSec }}>Updating…</Text>
            ) : null, { marginBottom: 12 })}
            {hasOrder && quoteLoading && !quote && (
              // Skeleton rows while the server prices the order (same shape as the bill, so nothing jumps).
              <View accessible accessibilityLabel="Calculating your bill" style={{ paddingVertical: 4 }}>
                {[0.4, 0.32, 0.46].map((w, idx) => (
                  <View style={[s.billRow, { marginBottom: 10 }]} key={idx}>
                    <View style={[s.skelBar, { width: `${w * 100}%` as any, backgroundColor: diet.track }]} />
                    <View style={[s.skelBar, { width: 54, backgroundColor: diet.track }]} />
                  </View>
                ))}
                <View style={[s.billRow, s.totalRow, { borderTopColor: diet.line, marginBottom: 0 }]}>
                  <View style={[s.skelBar, { width: 64, backgroundColor: diet.track }]} />
                  <View style={[s.skelBar, { width: 84, height: 20, backgroundColor: diet.track }]} />
                </View>
              </View>
            )}

            {hasOrder && !quote && !quoteLoading && quoteError && (
              <View style={{ paddingVertical: 4 }} accessibilityRole="alert">
                <Text style={[s.noticeTitle, { color: txt, fontSize: 13 }]}>{COLLEGE_CODES.includes(String(quoteError.code)) ? 'Not available at your college' : "We couldn't calculate your bill"}</Text>
                <Text style={[s.noticeSub, { color: txtSec, marginBottom: 10 }]}>{quoteError.message}</Text>
                {quoteError.code === 'CAMPUS_SOON' ? null : quoteError.code === 'ITEMS_UNAVAILABLE' || quoteError.code === 'BOOKING_ONLY_ITEMS' ? (
                  <TouchableOpacity style={s.smallBtn} activeOpacity={0.8} accessibilityRole="button" onPress={() => { const u = unavailableFrom(quoteError.body); removeItems(u); }}>
                    <Text style={s.smallBtnText}>Remove unavailable items</Text>
                  </TouchableOpacity>
                ) : quoteError.code === 'ADDONS_NOT_FOR_STALL' ? (
                  <TouchableOpacity style={s.smallBtn} activeOpacity={0.8} accessibilityRole="button" onPress={removeAddOns}>
                    <Text style={s.smallBtnText}>Remove add-ons</Text>
                  </TouchableOpacity>
                ) : quoteError.code === 'OPTION_INVALID' ? (
                  <TouchableOpacity style={s.smallBtn} activeOpacity={0.8} accessibilityRole="button" onPress={() => chooseOptionsAgain(quoteError.body)}>
                    <Text style={s.smallBtnText}>Choose again</Text>
                  </TouchableOpacity>
                ) : quoteError.code === 'MULTIPLE_STORES' || quoteError.code === 'ADDONS_ONLY' || quoteError.code === 'TOO_MANY_LINES' || quoteError.code === 'INVALID_QUANTITY' || quoteError.code === 'STORE_CLOSED' || quoteError.code === 'STORE_NOT_AT_CAMPUS' ? (
                  // Retrying gives the same answer: the basket itself has to change.
                  <TouchableOpacity style={s.smallBtn} activeOpacity={0.8} accessibilityRole="button" onPress={() => goHome(router, '/(tabs)/basket')}>
                    <Text style={s.smallBtnText}>Edit basket</Text>
                  </TouchableOpacity>
                ) : quoteError.code === 'MIN_ORDER_NOT_MET' && quoteError.body?.storeId ? (
                  <TouchableOpacity style={s.smallBtn} activeOpacity={0.8} accessibilityRole="button" onPress={() => router.push(`/restaurant/${quoteError.body.storeId}` as any)}>
                    <Text style={s.smallBtnText}>Add more items</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity style={s.smallBtn} activeOpacity={0.8} accessibilityRole="button" onPress={refreshQuote}>
                    <Text style={s.smallBtnText}>Try again</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {hasOrder && quote && (
              <View style={{ opacity: quoteLoading ? 0.5 : 1 }}>
                <View style={s.billRow}>
                  <Text style={[s.billLabel, { color: txtSec }]}>Item total</Text>
                  <Text style={[s.billVal, { color: txt }]}>{formatINR(quote.subtotal)}</Text>
                </View>
                <View style={s.billRow}>
                  <Text style={[s.billLabel, { color: txtSec }]}>Delivery fee</Text>
                  <Text style={[s.billVal, { color: quote.deliveryFee === 0 ? SAVE_GREEN(isDark) : txt }]}>
                    {quote.deliveryFee === 0 ? 'Free' : formatINR(quote.deliveryFee)}
                  </Text>
                </View>
                {Number(quote.doorDeliveryFee) > 0 && (
                  <View style={s.billRow}>
                    <Text style={[s.billLabel, { color: txtSec }]}>Door delivery</Text>
                    <Text style={[s.billVal, { color: txt }]}>{formatINR(Number(quote.doorDeliveryFee))}</Text>
                  </View>
                )}
                {Number(quote.platformFee) > 0 && (
                  <View style={s.billRow}>
                    <Text style={[s.billLabel, { color: txtSec }]}>Platform fee</Text>
                    <Text style={[s.billVal, { color: txt }]}>{formatINR(Number(quote.platformFee))}</Text>
                  </View>
                )}
                {quote.packagingFee > 0 && (
                  <View style={s.billRow}>
                    <Text style={[s.billLabel, { color: txtSec }]}>Packaging</Text>
                    <Text style={[s.billVal, { color: txt }]}>{formatINR(quote.packagingFee)}</Text>
                  </View>
                )}
                {quote.taxes > 0 && (
                  <View style={s.billRow}>
                    <Text style={[s.billLabel, { color: txtSec }]}>Taxes</Text>
                    <Text style={[s.billVal, { color: txt }]}>{formatINR(quote.taxes)}</Text>
                  </View>
                )}
                {(quote.discounts || []).filter((disc) => disc && disc.amount > 0).map((disc, idx) => (
                  <View style={s.billRow} key={`${disc.type}-${idx}`}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
                      <Ionicons name="pricetag-outline" size={12} color={SAVE_GREEN(isDark)} />
                      <Text style={[s.billLabel, { color: SAVE_GREEN(isDark), flex: 1 }]} numberOfLines={1}>{plainDiscountLabel(disc.label)}</Text>
                    </View>
                    <Text style={[s.billVal, { color: SAVE_GREEN(isDark) }]}>{formatINR(-Math.abs(Number(disc.amount) || 0))}</Text>
                  </View>
                ))}
                <View style={[s.billRow, s.totalRow, { borderTopColor: diet.line }]}>
                  <Text style={{ fontSize: 15, fontWeight: '900', color: txt }}>{isStallOrder ? 'Pay the stall' : 'To pay'}</Text>
                  <Text style={[s.totalVal, { color: diet.acc }]} accessibilityLabel={`${isStallOrder ? 'Pay the stall' : 'To pay'} ${formatINR(quote.finalPrice)}`}>{formatINR(quote.finalPrice)}</Text>
                </View>
                {isStallOrder && (
                  <Text style={[s.helperText, { color: txtSec, marginTop: 6 }]}>{stallPayCopy(stallName)}.</Text>
                )}
                {quote.totalDiscount > 0 && (
                  <View style={[s.savePill, { backgroundColor: isDark ? 'rgba(52,211,153,0.12)' : '#ECFDF5' }]}>
                    <Ionicons name="pricetag" size={12} color={SAVE_GREEN(isDark)} />
                    <Text style={[s.savingsText, { color: SAVE_GREEN(isDark) }]}>You save {formatINR(quote.totalDiscount)} on this order</Text>
                  </View>
                )}
                {/* Each shop is its own order (owner, 5 Nov 2026): say so when the basket holds other shops. */}
                {!isStallOrder && restaurantGroups.length > 1 && (
                  <View style={[s.inlineWarn, { marginTop: 10 }]}>
                    <Ionicons name="layers-outline" size={13} color={txtSec} />
                    <Text style={[s.helperText, { color: txtSec, marginBottom: 0, flex: 1 }]}>
                      This order is only from {quote.store?.name || 'this store'}, with its own fees. The other {restaurantGroups.length - 1 === 1 ? 'shop stays' : 'shops stay'} in your basket for their own order.
                    </Text>
                  </View>
                )}
                <FssaiLine number={quote.store?.fssaiLicenseNumber} storeName={quote.store?.name || undefined} color={txtSec} />
              </View>
            )}

            {hasCustom && (
              <View style={[hasOrder && { borderTopWidth: 1, borderTopColor: diet.line, marginTop: 12, paddingTop: 12 }]}>
                <View style={s.billRow}>
                  <Text style={[s.billLabel, { color: txtSec }]}>Shopping list (estimate)</Text>
                  <Text style={[s.billVal, { color: customEstimate > 0 ? txt : txtSec }]}>{customEstimate > 0 ? formatINR(customEstimate) : 'After shopping'}</Text>
                </View>
                <Text style={[s.helperText, { color: txtSec }]}>
                  A rider shops your list. You pay the actual shop bill plus shopping and delivery fees, in cash on delivery.
                </Text>
              </View>
            )}
          </View>
        </StaggeredSection>

        {/* What is about to be placed, in one glance (all real picks from this screen). */}
        {!!campus && address.trim().length >= 3 && (
          <View style={[s.summaryCard, { backgroundColor: diet.soft, borderColor: diet.line }]} accessible accessibilityLabel={`Delivering to ${campusLabel} - ${address.trim()}${selectedSlot ? `, ${selectedSlot.label}` : ''}. Paying by ${isStallOrder || paymentMethod === 'COD' ? 'cash on delivery' : 'ZenWe Wallet'}.`}>
            <View style={s.summaryRow}>
              <Ionicons name="location-outline" size={14} color={diet.acc} />
              <Text style={[s.summaryText, { color: txt }]} numberOfLines={1}>{campusLabel} - {address.trim()}</Text>
            </View>
            {!!selectedSlot && (
              <View style={s.summaryRow}>
                <Ionicons name="time-outline" size={14} color={diet.acc} />
                <Text style={[s.summaryText, { color: txt }]} numberOfLines={1}>{selectedSlot.label}</Text>
              </View>
            )}
            <View style={s.summaryRow}>
              <Ionicons name={!isStallOrder && paymentMethod === 'Wallet' ? 'wallet-outline' : 'cash-outline'} size={14} color={diet.acc} />
              <Text style={[s.summaryText, { color: txt }]} numberOfLines={1}>
                {isStallOrder ? `Cash to ${stallName}` : paymentMethod === 'Wallet' ? 'ZenWe Wallet' : 'Cash on delivery'}
                {!isStallOrder && hasCustom && paymentMethod === 'Wallet' ? ' · list in cash' : ''}
              </Text>
            </View>
          </View>
        )}

        <FloatingPulse color={dFill} style={s.placeBtnContainer}>
          <ActionPressable
            style={[s.placeBtn, { width: '100%', opacity: canPlace || placing ? 1 : 0.5 }]}
            onPress={handlePlaceOrder}
            disabled={placing}
            sound="success"
            accessibilityRole="button"
            accessibilityLabel={placing ? 'Placing your order' : 'Place order'}
            accessibilityState={{ disabled: placing || !canPlace, busy: placing }}
          >
            {placing ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <ActivityIndicator color="#fff" />
                <Text style={[s.placeText, { fontSize: 14 }]}>Placing your order…</Text>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name={isClosed ? 'moon-outline' : 'bag-check-outline'} size={18} color="#fff" />
                <Text style={s.placeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                  {isClosed
                    ? 'Closed for the night'
                    : hasOrder && quote
                      ? `Place order · ${formatINR(quote.finalPrice)}`
                      : `Place order${totalItems ? ` · ${plural(totalItems, 'item')}` : ''}`}
                </Text>
              </View>
            )}
          </ActionPressable>
        </FloatingPulse>
        {!!placeHint && (
          <Text style={[s.placeHint, { color: txtSec }]} accessibilityLiveRegion="polite">{placeHint}</Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The diet accent as a fill under white text (a deeper step in dark). */
const dFillNow = () => (isDarkNow() ? mixHex(dietNow().acc, '#000000', 0.3) : dietNow().acc);
// Diet-following sheet (one per look: light/dark x Non-veg/Veg).
const s = themedSheet(() => ({
  container: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: Platform.OS === 'android' ? 40 : 50, paddingBottom: 16, borderBottomWidth: 1, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  backBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  title: { fontSize: 19, fontWeight: '900', letterSpacing: -0.2 },
  scroll: { padding: 16 },
  sectionHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  // ZenWe section signature: a 4px brand accent bar before the title.
  accentBar: { width: 4, height: 16, borderRadius: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '900', letterSpacing: -0.1, marginBottom: 12 },
  sectionSub: { fontSize: 12, fontWeight: '600', lineHeight: 17, marginBottom: 12, marginLeft: 12 },
  headTag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  caption: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 8 },
  fieldLabel: { fontSize: 12, fontWeight: '800', letterSpacing: 0.1, marginBottom: 6 },
  inlineWarn: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginBottom: 10 },
  campusRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  campusBtnNew: { flex: 1, minHeight: 92, paddingVertical: 12, paddingHorizontal: 8, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, position: 'relative', overflow: 'hidden' },
  campusLabelNew: { fontSize: 15, fontWeight: '900', letterSpacing: -0.1 },
  campusSubLabelNew: { fontSize: 12, fontWeight: '600', marginTop: 2, textAlign: 'center', lineHeight: 16 },
  activeCheckWrap: { position: 'absolute', top: 8, right: 8 },
  activeCheckBadge: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, fontSize: 14, marginBottom: 10, fontWeight: '600', minHeight: 50 },
  inputWrap: { position: 'relative' },
  inputWithClear: { paddingRight: 40 },
  clearField: { position: 'absolute', right: 12, top: 0, height: 50, justifyContent: 'center' },
  fieldIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  notesRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, marginBottom: 6 },
  blockChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, minHeight: 34, borderRadius: 999, borderWidth: 1.5 },
  placeChip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5 },
  helperText: { fontSize: 12, fontWeight: '600', lineHeight: 17, marginBottom: 6 },
  payRowNew: { gap: 10, marginBottom: 12 },
  payCardNew: { padding: 14, borderRadius: 18, borderWidth: 1.5 },
  payIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  payCardTitle: { fontSize: 14, fontWeight: '800', letterSpacing: 0.1 },
  payCardDesc: { fontSize: 12, fontWeight: '600', marginTop: 2, lineHeight: 16 },
  pricePill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  radioOuter: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioInner: { width: 10, height: 10, borderRadius: 5 },
  billCard: { padding: 16, borderRadius: 20, ...SHADOWS.card },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 9, gap: 10 },
  billLabel: { fontSize: 13, fontWeight: '700', letterSpacing: 0.1 },
  billVal: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  totalRow: { borderTopWidth: 1, borderStyle: 'dashed', paddingTop: 12, marginTop: 6 },
  totalVal: { fontSize: 24, fontWeight: '900', letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  skelBar: { height: 12, borderRadius: 6 },
  savePill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, marginTop: 8 },
  savingsText: { fontSize: 12, fontWeight: '800', textAlign: 'center' },
  summaryCard: { marginTop: 20, padding: 12, borderRadius: 16, borderWidth: 1, gap: 6 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  summaryText: { flex: 1, fontSize: 12.5, fontWeight: '700' },
  placeBtnContainer: {
    marginTop: 14,
    marginBottom: 8,
  },
  placeBtn: {
    backgroundColor: dFillNow(),
    minHeight: 56,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.redGlow,
  },
  placeText: { fontSize: 16, fontWeight: '900', color: '#fff', letterSpacing: 0.2 },
  placeHint: { fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: 4, marginBottom: Platform.OS === 'android' ? 80 : 40 },

  noticeCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, marginBottom: 16 },
  noticeIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  noticeTitle: { fontSize: 14, fontWeight: '800' },
  noticeSub: { fontSize: 12, fontWeight: '600', marginTop: 3, lineHeight: 17 },
  smallBtn: { alignSelf: 'flex-start', backgroundColor: dFillNow(), paddingHorizontal: 16, minHeight: 34, justifyContent: 'center', borderRadius: 999 },
  smallBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },

  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  centerIcon: { width: 84, height: 84, borderRadius: 42, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  centerTitle: { fontSize: 19, fontWeight: '900', letterSpacing: -0.2, marginBottom: 8, textAlign: 'center' },
  centerSub: { fontSize: 13, textAlign: 'center', lineHeight: 20, marginBottom: 22, maxWidth: 300 },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: dFillNow(), paddingHorizontal: 28, minHeight: 50, borderRadius: 999, ...SHADOWS.redGlow },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },

  // Suggested Extras
  extrasScroll: { gap: 10, paddingRight: 16 },
  extraCard: { width: 128, padding: 10, borderRadius: 18, borderWidth: 1, alignItems: 'center' },
  extraImg: { width: '100%', height: 72, borderRadius: 12 },
  extraName: { fontSize: 12, fontWeight: '700', marginTop: 8, width: '100%', textAlign: 'center', lineHeight: 16, minHeight: 32 },
  extraPrice: { fontSize: 13, fontWeight: '900', marginTop: 2, fontVariant: ['tabular-nums'] },
  extraAddBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 14, minHeight: 28, borderRadius: 999, marginTop: 8 },
  extraAddText: { fontSize: 12, fontWeight: '800', color: '#FFF' },

  // Coupons (ticket look: side notches + a dashed tear line)
  couponsScroll: { gap: 12, paddingLeft: 2, paddingRight: 16 },
  couponCard: { width: 140, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, alignItems: 'center', position: 'relative' },
  ticketNotch: { position: 'absolute', top: 34, width: 14, height: 14, borderRadius: 7, borderWidth: 1 },
  ticketRule: { alignSelf: 'stretch', borderTopWidth: 1, borderStyle: 'dashed', marginTop: 8, marginBottom: 6 },
  couponIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  couponCode: { fontSize: 13, fontWeight: '900', letterSpacing: 0.6 },
  couponType: { fontSize: 12, fontWeight: '600', marginTop: 2, textAlign: 'center', lineHeight: 16 },
  couponFoot: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  activeIndicator: { fontSize: 12, fontWeight: '800' },
  emptyCoupons: { padding: 18, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', alignItems: 'center' },
  emptyCouponsText: { fontSize: 13, fontWeight: '800' },
  emptyCouponsSub: { fontSize: 12, fontWeight: '700', marginTop: 2 },
}));
