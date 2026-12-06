import TabBackButton from '../../components/TabBackButton';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Image, View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, RefreshControl, Animated, LayoutAnimation, UIManager, Alert, TextInput } from 'react-native';
import ActivityIndicator from '../../components/ZenLoader'; // ZenWe loader (bowl + steam) in place of the circular spinner
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ShimmerCard } from '../../components/ShimmerLoader';
import { connectSocket } from '../../utils/socket';
import { COLORS, SHADOWS, surfaceLift } from '../../constants/theme';
import { ENDPOINTS } from '../../constants/api';
import { useTheme } from '../../context/ThemeContext';
import { useCartActions, basketKindOf } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../utils/auth';
import AmbientBackground from '../../components/AmbientBackground';
import { useDietLight } from '../../components/local/dietLightTheme';
import { StaggeredSection } from '../../components/AnimatedSection';
import Clipboard from '@react-native-clipboard/clipboard';
import { isReduceMotionOn } from '../../utils/reduceMotion';
import { ActionPressable } from '../../components/DopaminePressable';
import { isVendorFulfilled } from '../../utils/localVendor';
import { formatINR, formatISTDate, formatISTDateTime, plural } from '../../utils/format';
import { orderSlotLabel } from '../../utils/deliverySlots';
import { Ionicons } from '@expo/vector-icons';
import { plainDiscountLabel } from '../../utils/billLabel';
import { useTopInset } from '../../utils/useTopInset';
import StatusBarScrim from '../../components/StatusBarScrim';
import { productOptions, optionsUnitPrice, cleanPicks, type OptionPicks } from '../../components/ProductOptions';
import { orderPicksText } from '../../components/CustomizeDrawer';
import CbOrdersSection from '../../modules/campusBooking/CbOrdersSection';
import SymbolIcon from '../../components/SymbolIcon';
import { orderCode } from '../../utils/orderCode';
import { FillIn } from '../../components/ZenMotion';

// Enable LayoutAnimation for Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const ScalePressable = ({ children, onPress, style, activeOpacity = 0.92, accessibilityLabel, accessibilityHint, accessibilityState }: any) => {
  const scale = useRef(new Animated.Value(1)).current;

  // A calm press: a small, non-bouncy scale, and none at all with Reduce motion on.
  const springTo = (toValue: number) => {
    if (isReduceMotionOn()) return;
    Animated.spring(scale, { toValue, useNativeDriver: true, speed: 28, bounciness: 0 }).start();
  };

  return (
    <TouchableOpacity
      activeOpacity={activeOpacity}
      onPressIn={() => springTo(0.985)}
      onPressOut={() => springTo(1)}
      onPress={onPress}
      style={style}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        {children}
      </Animated.View>
    </TouchableOpacity>
  );
};

// Friendly labels for the backend status enum (never show raw enums like READYFORPICKUP).
const STATUS_LABEL: Record<string, string> = {
  Pending: 'Awaiting store',
  Accepted: 'Confirmed',
  Preparing: 'Preparing',
  ReadyForPickup: 'Ready for pickup',
  Picking: 'Rider at store',
  PickedUp: 'Out for delivery',
  OutForDelivery: 'Out for delivery',
  ArrivedAtGate: 'Rider at gate',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
};
const statusLabel = (s?: string) => {
  if (!s) return 'Awaiting store';
  if (STATUS_LABEL[s]) return STATUS_LABEL[s];
  if (__DEV__) console.warn('Unknown order status:', s);
  return 'In progress';
};
/** One plain line under the live progress bar: what is happening now, from the real status only. */
const STATUS_NOTE: Record<string, string> = {
  Pending: 'Sent to the store. Free to cancel from tracking until they accept.',
  Accepted: 'The store has your order.',
  Preparing: 'The store is preparing your order.',
  ReadyForPickup: 'Packed and waiting for the rider.',
  Picking: 'Your rider is at the store.',
  PickedUp: 'Your rider is on the way to campus.',
  OutForDelivery: 'On the way to you.',
  ArrivedAtGate: 'Your rider is at the gate. Keep your PIN ready.',
};
const STAGE_LABELS = ['Order placed', 'Order confirmed', 'Preparing', 'On the way', 'Delivered'];
const stageOf = (s?: string) => (['Picking', 'PickedUp', 'OutForDelivery', 'ArrivedAtGate'].includes(String(s)) ? 3
  : ['Preparing', 'ReadyForPickup'].includes(String(s)) ? 2 : s === 'Accepted' ? 1 : 0);
/** Expand / collapse and filter changes glide, except with Reduce motion on. */
const smoothLayout = () => { if (!isReduceMotionOn()) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); };
/** "4 8 2 1": screen readers read a PIN digit by digit, not as a number. */
const spacedDigits = (v: unknown) => String(v || '').split('').join(' ');
const DANGER = '#DC2626';
const DANGER_DARK = '#F87171';
const STAR_GOLD = '#F5B301';
/** "Ravi will call you on 98765 43210" (partner details set by Zenvy), else who usually calls. */
const callerLine = (b: any): string => {
  const d = b && typeof b.driverDetails === 'object' && b.driverDetails ? b.driverDetails : {};
  const name = typeof d.name === 'string' ? d.name.trim() : '';
  const phone = typeof d.phone === 'string' ? d.phone.replace(/\D/g, '').slice(-10) : '';
  const mine = typeof b?.contactPhone === 'string' ? b.contactPhone.replace(/\D/g, '').slice(-10) : '';
  const onMine = mine.length === 10 ? ` on ${mine.slice(0, 5)} ${mine.slice(5)}` : '';
  if (name && phone.length === 10) return `${name} (${phone.slice(0, 5)} ${phone.slice(5)}) will call you${onMine}.`;
  if (name) return `${name} will call you${onMine}.`;
  return `The partner or the ZenWe team will call you${onMine} to confirm the details.`;
};

/** One short reference for orders and bookings: the last 6 characters of the id. */
const shortRef = (id: unknown) => String(id || '').slice(-6).toUpperCase();
const FILTER_LABEL: Record<string, string> = { ALL: 'All', ACTIVE: 'Active', PAST: 'Past', SERVICES: 'Services' };
const isActiveStatus = (s?: string) => s !== 'Delivered' && s !== 'Cancelled';
const PIN_STATUSES = ['Accepted', 'Preparing', 'ReadyForPickup', 'Picking', 'PickedUp', 'ArrivedAtGate'];

// The server sends at most this many orders per page (GET /api/orders/myorders).
const ORDERS_SERVER_PAGE = 50;
const orderKey = (o: any) => String(o?._id || o?.id || '');
// Order search, on the phone too (a server without ?q= support still gets a working search box).
const orderMatches = (o: any, q: string): boolean => {
  if (!q) return true;
  // The order ID too: "ZEN-123" / "zen 123" / "123".
  const code = orderCode(o).toLowerCase();
  const hay = [o?.restaurantName, o?.restaurant?.name, o?.category === 'Mega Basket' ? 'shopping list' : '', code, code.replace('zen-', 'zen ')]
    .concat(parseItems(o?.items).map((i: any) => i?.name))
    .filter(Boolean).join(' ').toLowerCase();
  return q.split(' ').every((w) => hay.includes(w));
};

const parseItems = (raw: any): any[] => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try { const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
  }
  return [];
};

const parseBreakdown = (raw: any): any => {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try { return JSON.parse(raw); } catch { return null; }
};

// Service bookings (repairs, print, laundry, tailoring…)
const SERVICE_STATUS_LABEL: Record<string, string> = {
  REQUESTED: 'Requested',
  DIAGNOSED_QUOTED: 'Quote ready',
  CONFIRMED: 'Confirmed',
  IN_PROGRESS: 'In progress',
  READY_FOR_DELIVERY: 'Ready for delivery',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  RATED: 'Rated',
};
const serviceStatusLabel = (s?: string) => (s && SERVICE_STATUS_LABEL[s]) || (s ? s.replace(/_/g, ' ').toLowerCase() : 'Requested');
const isServiceOpen = (s?: string) => s !== 'COMPLETED' && s !== 'CANCELLED';
// The partner has the student's items: cancelling goes through support (the server refuses it too).
const PICKED_UP_STATUSES = ['IN_PROGRESS', 'READY_FOR_DELIVERY'];
const formatWhen = (iso?: string) => formatISTDateTime(iso);

const amountCharged = (o: any) => Number(o.finalPrice ?? o.priceBreakdown?.finalPrice ?? o.totalPrice ?? 0) || 0;

const STORE_GONE_TEXT = 'This store is no longer on ZenWe.';
/** The order's store was deleted: the server then clears restaurantId on its orders and the joined store comes back null. */
const storeGoneFromOrder = (o: any) => !(o?.restaurantId || o?.restaurant?.id) || o?.restaurant === null;
const storeIdOf = (o: any) => String(o?.restaurantId || o?.restaurant?.id || '');

export default function OrdersScreen() {
  // Real status-bar inset, never less than the old fixed padding (utils/useTopInset)
  const topPad = useTopInset();
  const router = useRouter();
  const { isDark, colors } = useTheme();
  const { user, refreshUser } = useAuth();
  const { addToCart } = useCartActions();
  const [orders, setOrders] = useState<any[]>([]);
  // Paging past the newest 50 (?before=) and search (?q=); both degrade to the loaded list.
  const [hasMoreOrders, setHasMoreOrders] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [searchResults, setSearchResults] = useState<any[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'PAST' | 'SERVICES'>('ALL');
  // Order history renders 15 cards at a time (it lives inside a ScrollView with the filters and
  // bookings, so it is paged rather than virtualized); more mount as the user nears the end.
  const ORDER_PAGE = 15;
  const [orderLimit, setOrderLimit] = useState(ORDER_PAGE);
  useEffect(() => { setOrderLimit(ORDER_PAGE); }, [filter]);
  const growingOrders = useRef(false);
  const onOrdersScroll = useCallback((e: any) => {
    const ne = e?.nativeEvent || {};
    const nearEnd = (ne.contentOffset?.y || 0) + (ne.layoutMeasurement?.height || 0) > (ne.contentSize?.height || 0) - 800;
    if (nearEnd && !growingOrders.current) {
      growingOrders.current = true;
      setOrderLimit((n) => n + ORDER_PAGE);
      setTimeout(() => { growingOrders.current = false; }, 250);
    }
  }, []);
  // Status-bar backdrop once the list scrolls under the clock (phone test 6 Dec 2026); the paging check above
  // still runs as the listener.
  const scrollY = useRef(new Animated.Value(0)).current;
  const onScrollEvent = useRef(Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true, listener: onOrdersScroll })).current;
  const [bookings, setBookings] = useState<any[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [bookingsLoaded, setBookingsLoaded] = useState(false);
  const [bookingDetail, setBookingDetail] = useState<Record<string, any>>({});
  const [bookingBusyId, setBookingBusyId] = useState<string | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);
  // "Copied" shows on the chip that was tapped (order ID or PIN) for a moment instead of a blocking alert.
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyText = (key: string, value: string) => {
    if (!value) return;
    Clipboard.setString(value);
    setCopiedKey(key);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => { if (mountedRef.current) setCopiedKey(null); }, 1600);
  };
  useEffect(() => () => { if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current); }, []);
  // Stores a Reorder found gone (404: deleted, or switched off and hidden from customers). Their cards say so
  // instead of offering a Reorder that can only fail again.
  const [goneStores, setGoneStores] = useState<Set<string>>(() => new Set());
  // State updates are async: this ref stops a fast double tap from confirming a quote twice.
  const acceptingRef = useRef(false);
  const { segment, bookingId } = useLocalSearchParams<{ segment?: string | string[]; bookingId?: string | string[] }>();
  const segmentParam = Array.isArray(segment) ? segment[0] : segment;
  // A "Quote ready" notification opens Services with that booking expanded.
  const bookingParam = String((Array.isArray(bookingId) ? bookingId[0] : bookingId) || '');
  const openedBookingRef = useRef('');
  useEffect(() => {
    if (segmentParam === 'services' || bookingParam) setFilter('SERVICES');
  }, [segmentParam, bookingParam]);
  const mountedRef = useRef(true);
  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const handleReorder = async (order: any) => {
    const orderKey = order._id || order.id;
    if (reorderingId) return;
    const items = parseItems(order.items);
    if (items.length === 0) {
      Alert.alert('Reorder unavailable', 'We could not find the items from this order.');
      return;
    }
    const targetRestaurantId = order.restaurantId || order.restaurant?.id;
    const targetRestaurantName = order.restaurantName || order.restaurant?.name || 'this store';
    if (!targetRestaurantId) {
      Alert.alert('Reorder unavailable', STORE_GONE_TEXT);
      return;
    }

    setReorderingId(orderKey);
    try {
      // Re-read the live store (the store page's own data: today's prices, availability and each product's
      // choices, automatic weights included) so the basket shows what the bill will be.
      const res = await apiFetch(`${ENDPOINTS.restaurants}/${encodeURIComponent(targetRestaurantId)}`);
      if (res.status === 404) {
        // Deleted, or switched off and hidden from customers: say so (not "check your connection") and drop the button.
        if (mountedRef.current) {
          setGoneStores((prev) => new Set(prev).add(String(targetRestaurantId)));
          Alert.alert('Reorder unavailable', STORE_GONE_TEXT);
        }
        return;
      }
      if (!res.ok) throw new Error(`store ${res.status}`);
      const store = await res.json();
      const menu = Array.isArray(store?.menu) ? store.menu : [];
      const menuById = new Map<string, any>();
      (Array.isArray(menu) ? menu : []).forEach((m: any) => menuById.set(String(m.id || m._id), m));

      const available: { item: any; live: any }[] = [];
      const dropped: string[] = [];
      items.forEach((item: any) => {
        const itemId = String(item.menuItemId || item.id || item._id || '');
        const live = itemId ? menuById.get(itemId) : null;
        // Stall orders take no add-ons: skip the old order's add-on lines
        if (item.isAddOn && isVendorFulfilled(order)) return;
        if (!live || live.isAvailable === false) {
          // Add-ons (EXTRAS) live in a different store; the basket offers them again at checkout.
          if (!item.isAddOn) dropped.push(item.name || 'An item');
          return;
        }
        available.push({ item, live });
      });

      if (!mountedRef.current) return;
      if (available.length === 0) {
        Alert.alert('Items unavailable', `None of the items from this order are available at ${targetRestaurantName} right now.`);
        return;
      }

      // Every basket keeps several shops side by side (one order each at checkout), so these lines simply join it;
      // addToCart returns false only when an item is already at its limit (it says so itself).
      let addedAny = false;
      available.forEach(({ item, live }) => {
        // A product with choices is priced from today's choices for the same picks (a 1 kg pack at the 1 kg price,
        // not the default pack's); older customised lines carry their add-on cost on top of today's base price.
        // The server quote is still the bill.
        const picks = item.customizations && typeof item.customizations === 'object' && !Array.isArray(item.customizations) ? item.customizations as OptionPicks : null;
        const groups = productOptions(live);
        const base = Number(live.price) || 0;
        const hasCustom = !!(picks && Object.keys(picks).length);
        const unit = groups.length && hasCustom
          ? optionsUnitPrice(base, groups, cleanPicks(groups, picks as OptionPicks))
          : base + (hasCustom ? Math.max(0, Number(item.addOnPrice) || 0) : 0);
        const added = addToCart({
            id: String(live.id || live._id),
            name: live.name || item.name,
            price: unit,
            basePrice: Number(live.price) || 0,
            image: live.imageUrl || item.image || '',
            restaurantId: targetRestaurantId,
            restaurantName: targetRestaurantName,
            quantity: Math.min(Math.max(Number(item.quantity) || 1, 1), 20),
            customizations: item.customizations || undefined,
            vendorType: order.category || undefined,
            ...(isVendorFulfilled(order) ? { isStall: true } : {}),
        });
        if (added) addedAny = true;
      });
      if (!addedAny) return; // nothing was added (the basket already showed why)

      if (dropped.length > 0) {
        Alert.alert(
          'Some items are unavailable',
          `${dropped.join(', ')} ${dropped.length === 1 ? 'is' : 'are'} not available right now, so we left ${dropped.length === 1 ? 'it' : 'them'} out.`
        );
      }
      router.push(`/(tabs)/basket?basket=${basketKindOf({ isStall: isVendorFulfilled(order), vendorType: order.category })}` as any);
    } catch (e) {
      console.error('Reorder error:', e);
      if (mountedRef.current) Alert.alert('Could not reorder', 'Please check your connection and try again.');
    } finally {
      if (mountedRef.current) setReorderingId(null);
    }
  };

  const fetchOrders = useCallback(async (mode: 'initial' | 'silent' = 'initial') => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    // Full-screen skeleton only for the very first load; later refreshes keep the list on screen.
    if (mode === 'initial' && !hasLoadedRef.current) setLoading(true);
    try {
      const res = await apiFetch(ENDPOINTS.myOrders);
      if (!res.ok) throw new Error(`Server returned status ${res.status}`);
      const data = await res.json();
      if (!mountedRef.current) return;
      const fresh: any[] = Array.isArray(data) ? data : [];
      // A refresh brings the newest page; older pages the user already loaded stay below it.
      setOrders((prev) => {
        if (!prev.length || fresh.length < ORDERS_SERVER_PAGE) return fresh;
        const ids = new Set(fresh.map(orderKey));
        const oldest = new Date(fresh[fresh.length - 1]?.createdAt || 0).getTime();
        const older = prev.filter((o) => !ids.has(orderKey(o)) && new Date(o?.createdAt || 0).getTime() < oldest);
        return [...fresh, ...older];
      });
      if (!hasLoadedRef.current) setHasMoreOrders(fresh.length >= ORDERS_SERVER_PAGE);
      setError(null);
      hasLoadedRef.current = true;
    } catch (e: any) {
      console.error('Orders sync error:', e);
      if (mountedRef.current) setError('We could not load your orders. Check your connection and try again.');
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) setLoading(false);
    }
  }, []);
  const fetchOrdersRef = useRef(fetchOrders);
  fetchOrdersRef.current = fetchOrders;

  // Older orders: the page before the oldest one on screen. A server that ignores ?before= sends the
  // same newest page again; nothing new is added and the button goes away.
  const loadOlderOrders = useCallback(async () => {
    if (loadingOlder) return;
    const oldest = orders[orders.length - 1]?.createdAt;
    if (!oldest) { setHasMoreOrders(false); return; }
    setLoadingOlder(true);
    try {
      const res = await apiFetch(`${ENDPOINTS.myOrders}?before=${encodeURIComponent(String(oldest))}&limit=${ORDERS_SERVER_PAGE}`);
      if (!res.ok) throw new Error(`status ${res.status}`);
      const data = await res.json();
      if (!mountedRef.current) return;
      const page: any[] = Array.isArray(data) ? data : [];
      let added = 0;
      setOrders((prev) => {
        const ids = new Set(prev.map(orderKey));
        const extra = page.filter((o) => !ids.has(orderKey(o)));
        added = extra.length;
        return extra.length ? [...prev, ...extra] : prev;
      });
      setHasMoreOrders(page.length >= ORDERS_SERVER_PAGE && added > 0);
      setOrderLimit((n) => n + ORDER_PAGE);
    } catch {
      if (mountedRef.current) Alert.alert("Couldn't load older orders", 'Check your connection and try again.');
    } finally {
      if (mountedRef.current) setLoadingOlder(false);
    }
  }, [orders, loadingOlder]);

  // Search: instant on the loaded orders, then the server's ?q= finds older ones (debounced).
  const searchQ = orderSearch.trim().toLowerCase().replace(/\s+/g, ' ');
  useEffect(() => {
    if (searchQ.length < 2) { setSearchResults(null); setSearching(false); return; }
    let alive = true;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await apiFetch(`${ENDPOINTS.myOrders}?q=${encodeURIComponent(searchQ)}&limit=${ORDERS_SERVER_PAGE}`);
        const data = res.ok ? await res.json() : null;
        if (alive && mountedRef.current) setSearchResults(Array.isArray(data) ? data : null);
      } catch {
        if (alive && mountedRef.current) setSearchResults(null);
      } finally {
        if (alive && mountedRef.current) setSearching(false);
      }
    }, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [searchQ]);
  const listOrders: any[] = React.useMemo(() => {
    if (!searchQ) return orders;
    const seen = new Set<string>();
    return [...orders, ...(searchResults || [])]
      .filter((o) => { const k = orderKey(o); if (!k || seen.has(k)) return false; seen.add(k); return true; })
      .filter((o) => orderMatches(o, searchQ))
      .sort((a, b) => new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime());
  }, [orders, searchResults, searchQ]);

  const fetchBookings = useCallback(async () => {
    setBookingsLoading(true);
    try {
      const res = await apiFetch(ENDPOINTS.servicesMyBookings);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || `status ${res.status}`);
      if (!mountedRef.current) return;
      setBookings(Array.isArray(data?.bookings) ? data.bookings : []);
      setBookingsError(null);
      setBookingsLoaded(true);
    } catch (e) {
      console.warn('Service bookings error:', e);
      if (mountedRef.current) setBookingsError('We could not load your service bookings. Check your connection and try again.');
    } finally {
      if (mountedRef.current) setBookingsLoading(false);
    }
  }, []);
  // For the socket reconnect handler: reload service bookings too once they have been shown.
  const fetchBookingsRef = useRef(fetchBookings);
  fetchBookingsRef.current = fetchBookings;
  const bookingsLoadedRef = useRef(bookingsLoaded);
  bookingsLoadedRef.current = bookingsLoaded;

  const toggleBooking = async (id: string) => {
    smoothLayout();
    const next = expanded === id ? null : id;
    setExpanded(next);
    if (!next) return;
    try {
      const res = await apiFetch(ENDPOINTS.servicesDetail(id));
      const data = await res.json().catch(() => ({}));
      // Into the list row too: the card's status and its Accept quote button read the row, which may be stale
      // (a quote sent while the phone slept never arrived live).
      if (res.ok && data?.booking && mountedRef.current) applyBooking(id, data.booking);
    } catch {
      // The card already shows the list data; the timeline simply stays as it was.
    }
  };

  useEffect(() => {
    if (!bookingParam || openedBookingRef.current === bookingParam) return;
    if (!bookings.some((x) => String(x.id || x._id) === bookingParam)) return;
    openedBookingRef.current = bookingParam;
    if (expanded !== bookingParam) toggleBooking(bookingParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingParam, bookings]);

  const applyBooking = (id: string, booking: any) => {
    if (!booking || !mountedRef.current) return;
    setBookings(prev => prev.map(x => (String(x.id || x._id) === id ? { ...x, ...booking } : x)));
    setBookingDetail(prev => ({ ...prev, [id]: booking }));
  };

  const cancelBooking = (b: any) => {
    const id = String(b.id || b._id);
    Alert.alert('Cancel this booking?', `${b.title || 'This service'} will be cancelled.`, [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel booking',
        style: 'destructive',
        onPress: async () => {
          setBookingBusyId(id);
          try {
            const res = await apiFetch(ENDPOINTS.servicesCancel(id), { method: 'POST', body: JSON.stringify({ reason: 'Cancelled by customer' }) });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              // The server sends the current booking back (e.g. already picked up): show its real stage.
              if (data?.booking) applyBooking(id, data.booking);
              Alert.alert('Could not cancel', data?.message || 'Please try again in a moment.');
              return;
            }
            applyBooking(id, data.booking || { ...b, status: 'CANCELLED' });
          } catch {
            Alert.alert('Could not cancel', 'Please check your connection and try again.');
          } finally {
            if (mountedRef.current) setBookingBusyId(null);
          }
        },
      },
    ]);
  };

  const acceptQuote = async (b: any) => {
    if (acceptingRef.current) return;
    acceptingRef.current = true;
    const id = String(b.id || b._id);
    setBookingBusyId(id);
    try {
      // quotedAmount = the price the student saw: the server refuses (QUOTE_CHANGED) if it moved meanwhile.
      const res = await apiFetch(ENDPOINTS.servicesConfirmQuote(id), { method: 'POST', body: JSON.stringify({ acceptQuote: true, quotedAmount: b.quotedAmount }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        Alert.alert('Could not confirm', data?.message || 'Please try again in a moment.');
        return;
      }
      applyBooking(id, data.booking);
    } catch {
      Alert.alert('Could not confirm', 'Please check your connection and try again.');
    } finally {
      acceptingRef.current = false;
      if (mountedRef.current) setBookingBusyId(null);
    }
  };

  // Refetch every time the tab gains focus (after checkout, cancel, rating...).
  useFocusEffect(
    useCallback(() => {
      if (user) fetchOrders(hasLoadedRef.current ? 'silent' : 'initial');
      if (user && filter === 'SERVICES') fetchBookings();
    }, [user, fetchOrders, fetchBookings, filter])
  );

  // Clear the list when the account signs out.
  useEffect(() => {
    if (!user) {
      setOrders([]);
      setBookings([]);
      setBookingsLoaded(false);
      setBookingDetail({});
      hasLoadedRef.current = false;
    }
  }, [user]);

  // Live status for active orders: join each order room and patch the card in place.
  const activeIdsKey = orders
    .filter(o => isActiveStatus(o.status))
    .map(o => String(o._id || o.id))
    .sort()
    .join(',');
  // The ids are read through a ref: the server also sends every status change to this customer's own room
  // (user_<id>), so the listener stays on even with no active order joined (a just-placed order, or one that is not
  // in the list yet, still updates the screen). One emit covers both rooms, and a repeated status is harmless.
  const activeIdsRef = useRef<string[]>([]);
  activeIdsRef.current = activeIdsKey ? activeIdsKey.split(',') : [];
  const unknownRefetchAtRef = useRef(0);
  useEffect(() => {
    if (!user) return;
    let socket: any;
    try {
      socket = connectSocket();
    } catch {
      return;
    }
    const join = () => activeIdsRef.current.forEach(id => socket.emit('joinOrder', id));
    join();
    const onStatus = (payload: any) => {
      const pid = String(payload?.id || payload?.orderId || '');
      if (!pid || !payload?.status || !mountedRef.current) return;
      if (!activeIdsRef.current.includes(pid)) {
        // An order this list does not show as active (new, or loaded before it existed): read the list again,
        // at most every 3 s so a burst of events is one request.
        const now = Date.now();
        if (now - unknownRefetchAtRef.current > 3000) {
          unknownRefetchAtRef.current = now;
          if (payload.status === 'Cancelled' && Number(payload.refundedToWallet) > 0) refreshUser?.().catch(() => {});
          fetchOrdersRef.current?.('silent');
        }
        return;
      }
      // A store timeout / cancel refunds Wallet orders: keep the balance on Profile and Checkout current.
      if (payload.status === 'Cancelled' && Number(payload.refundedToWallet) > 0) refreshUser?.().catch(() => {});
      setOrders(prev => prev.map(o => (
        String(o._id || o.id) === pid
          ? {
              ...o,
              status: payload.status,
              ...(payload.finalPrice != null ? { finalPrice: payload.finalPrice } : {}),
              ...(payload.reason === 'STORE_TIMEOUT' ? { cancellationReason: 'The store did not accept the order in time' } : {}),
            }
          : o
      )));
      // Any cancel (store declined, no rider, support): reload quietly so its reason and refund show at once.
      if (payload.status === 'Cancelled') fetchOrdersRef.current?.('silent');
    };
    // Reconnected (phone woke up, network came back): rejoin and reload, since changes made while the socket was
    // down were never delivered (the list kept showing "Pending" until a manual pull-to-refresh).
    // (Service bookings catch up in their own effect below, which runs even with no food order in progress.)
    const onReconnect = () => { join(); fetchOrdersRef.current?.('silent'); };
    socket.on('connect', onReconnect);
    socket.on('statusUpdated', onStatus);
    return () => {
      socket.off('connect', onReconnect);
      socket.off('statusUpdated', onStatus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Join the room of every order that becomes active (the listener above is already on).
  useEffect(() => {
    if (!user || !activeIdsKey) return;
    let socket: any;
    try {
      socket = connectSocket();
    } catch {
      return;
    }
    activeIdsKey.split(',').forEach(id => socket.emit('joinOrder', id));
  }, [user, activeIdsKey]);

  // Admin / partner stage changes and quotes arrive live (server: serviceStatusUpdate to this user's room).
  useEffect(() => {
    if (!user) return;
    let socket: any;
    try {
      socket = connectSocket();
    } catch {
      return;
    }
    const onServiceStatus = (payload: any) => {
      const pid = String(payload?.id || '');
      if (!pid || !mountedRef.current) return;
      setBookings(prev => prev.map(x => (
        String(x.id || x._id) === pid
          ? {
              ...x,
              ...(payload.status ? { status: payload.status } : {}),
              ...(payload.quotedAmount != null ? { quotedAmount: payload.quotedAmount } : {}),
              ...(payload.finalAmount != null ? { finalAmount: payload.finalAmount } : {}),
            }
          : x
      )));
      // Pull the full booking (timeline note) for an open card, and the list for a new booking.
      apiFetch(ENDPOINTS.servicesDetail(pid))
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data?.booking || !mountedRef.current) return;
          setBookings(prev => (prev.some(x => String(x.id || x._id) === pid)
            ? prev.map(x => (String(x.id || x._id) === pid ? { ...x, ...data.booking } : x))
            : [data.booking, ...prev]));
          setBookingDetail(prev => ({ ...prev, [pid]: data.booking }));
        })
        .catch(() => {});
    };
    // Reconnected (the app closes its socket 30 s after going to the background): a quote or stage change sent
    // meanwhile never arrived, so reload the list (31 Oct 2026: a laundry-only student saw no "Accept quote").
    const onReconnect = () => { if (bookingsLoadedRef.current) fetchBookingsRef.current?.(); };
    socket.on('connect', onReconnect);
    socket.on('serviceStatusUpdate', onServiceStatus);
    return () => {
      socket.off('connect', onReconnect);
      socket.off('serviceStatusUpdate', onServiceStatus);
    };
  }, [user]);

  const onRefresh = async () => {
    setRefreshing(true);
    await (filter === 'SERVICES' ? fetchBookings() : fetchOrders('silent'));
    if (mountedRef.current) setRefreshing(false);
  };

  // Owner, 10 Nov 2026: Orders takes the app's new look - light diet band and page, glass cards, one diet accent.
  const d = useDietLight();
  const bg = d.pageDeep;
  // Solid, not see-through (owner, 9 Nov 2026: "square shape red colour, weird grading" on the phone): Android draws
  // the elevation shadow under a translucent card, so it showed through as a reddish square. These are the exact
  // colours of 74% white over the page, so the look is unchanged.
  const cardBg = isDark ? d.card : d.pageDeep === '#ECF5EF' ? '#FAFCFB' : '#FDFAFB';
  const lift = isDark
    ? { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 3 }
    : { shadowColor: d.dk, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 3 };
  const txt = colors.text;
  const txtSec = colors.textSecondary;
  const border = isDark ? d.edge : 'rgba(255,255,255,0.95)';
  // Card borders are near-white in light mode (a glass edge), so lines drawn inside a card use the diet line colour.
  const divider = isDark ? d.edge : d.line;
  const goldColor = d.acc;
  const dl = d;

  if (!user) {
    return (
      <View style={[st.container, { paddingTop: topPad, backgroundColor: bg, justifyContent: 'center', alignItems: 'center', padding: 20 }]}>
        <AmbientBackground />
        <View style={[st.emptyIcon, { backgroundColor: d.soft, borderColor: d.line, width: 84, height: 84, borderRadius: 42 }]}>
          <Ionicons name="receipt-outline" size={36} color={d.acc} />
        </View>
        <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '800', color: txt, letterSpacing: -0.2, textAlign: 'center', marginBottom: 8 }}>
          Sign in to see your orders
        </Text>
        <Text style={{ fontSize: 13.5, color: txtSec, fontWeight: '500', textAlign: 'center', marginBottom: 26, lineHeight: 20, maxWidth: 300 }}>
          Follow every delivery live, keep your Delivery PIN handy and reorder a favourite in one tap.
        </Text>
        <TouchableOpacity
          activeOpacity={0.85}
          style={{
            backgroundColor: d.acc,
            paddingHorizontal: 32,
            minHeight: 50,
            justifyContent: 'center',
            borderRadius: 999,
            ...SHADOWS.redGlow,
            shadowColor: d.acc,
          }}
          onPress={() => router.push('/login' as any)}
          accessibilityRole="button"
          accessibilityLabel="Sign in or sign up"
        >
          <Text style={{ color: d.onAcc, fontSize: 14, fontWeight: '800', letterSpacing: 0.2 }}>Sign in or sign up</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={{ marginTop: 14, minHeight: 40, justifyContent: 'center', paddingHorizontal: 12 }}
          onPress={() => router.push('/(tabs)' as any)}
          accessibilityRole="button"
          accessibilityLabel="See places delivering to campus"
        >
          <Text style={{ fontSize: 13, fontWeight: '700', color: d.acc }}>See places delivering to campus</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const toggleExpand = (id: string) => {
    smoothLayout();
    setExpanded(expanded === id ? null : id);
  };
  const danger = isDark ? DANGER_DARK : DANGER;
  // Bill amounts line up in one column (tabular figures).
  const billValue = (c: string) => ({ fontSize: 12.5, color: c, fontWeight: '700' as const, fontVariant: ['tabular-nums' as const] });
  // Unlit stars and empty tracks follow the theme (a light grey star glowed on dark cards).
  const starOff = isDark ? 'rgba(255,255,255,0.22)' : '#E2E2E6';
  /** Soft accent circle behind every empty / error icon, so those states share one look. */
  const EmptyIcon = ({ name }: { name: any }) => (
    <View style={[st.emptyIcon, { backgroundColor: d.soft, borderColor: d.line }]}>
      <Ionicons name={name} size={30} color={d.acc} />
    </View>
  );
  /** Section title with ZenWe's 4px accent bar and a round count pill. */
  const SectionTitle = ({ title, count, top }: { title: string; count?: string; top: number }) => (
    <View style={[st.sectionRow, { marginTop: top }]}>
      <View style={[st.sectionBar, { backgroundColor: d.acc }]} />
      <Text accessibilityRole="header" style={[st.sectionTitle, { color: txt }]}>{title}</Text>
      {count ? (
        <View style={[st.countPill, { backgroundColor: d.soft }]}>
          <Text style={[st.countPillText, { color: d.acc }]}>{count}</Text>
        </View>
      ) : null}
    </View>
  );
  const filterMatch = (o: any) => {
    if (filter === 'ACTIVE') return isActiveStatus(o.status);
    if (filter === 'PAST') return !isActiveStatus(o.status);
    return true;
  };
  const visibleOrders = listOrders.filter(filterMatch);
  const activeCount = orders.filter((o) => isActiveStatus(o.status)).length;
  const openBookings = bookings.filter((b) => isServiceOpen(b.status)).length;

  const statusColor = (s: string) => {
    if (s === 'Delivered') return txtSec;
    if (s === 'Cancelled') return txtSec;
    return goldColor;
  };

  const renderServices = () => {
    if (bookingsLoading && !bookingsLoaded) {
      return (
        <View style={{ paddingHorizontal: 16, gap: 12 }} accessible accessibilityLabel="Loading your service bookings">
          <ShimmerCard />
          <ShimmerCard />
        </View>
      );
    }
    if (bookingsError && bookings.length === 0) {
      return (
        <View style={[st.emptyBox, { backgroundColor: cardBg, borderColor: border }, lift]}>
          <EmptyIcon name="cloud-offline-outline" />
          <Text accessibilityRole="header" style={[st.emptyTitle, { color: txt }]}>Couldn't load your bookings</Text>
          <Text style={[st.emptyDesc, { color: txtSec }]}>{bookingsError}</Text>
          <TouchableOpacity style={[st.browseBtn, { backgroundColor: d.acc, shadowColor: d.acc }]} activeOpacity={0.85} onPress={fetchBookings} accessibilityRole="button" accessibilityLabel="Try loading bookings again">
            <Ionicons name="refresh" size={15} color={d.onAcc} />
            <Text style={[st.browseBtnText, { color: d.onAcc }]}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (bookings.length === 0) {
      return (
        <View style={[st.emptyBox, { backgroundColor: cardBg, borderColor: border }, lift]}>
          <EmptyIcon name="shirt-outline" />
          <Text accessibilityRole="header" style={[st.emptyTitle, { color: txt }]}>No service bookings yet</Text>
          <Text style={[st.emptyDesc, { color: txtSec }]}>
            Book laundry or another campus service and follow every step of it right here.
          </Text>
          <TouchableOpacity style={[st.browseBtn, { backgroundColor: d.acc, shadowColor: d.acc }]} activeOpacity={0.85} onPress={() => router.push({ pathname: '/(tabs)/services', params: { tab: 'services' } } as any)} accessibilityRole="button" accessibilityLabel="Browse services">
            <Text style={[st.browseBtnText, { color: d.onAcc }]}>Browse services</Text>
            <Ionicons name="arrow-forward" size={15} color={d.onAcc} />
          </TouchableOpacity>
        </View>
      );
    }
    return bookings.map((b, idx) => {
      const bid = String(b.id || b._id);
      const detail = bookingDetail[bid] || b;
      const isOpen = isServiceOpen(b.status);
      const isExpanded = expanded === bid;
      // A fresh quote is what the student is asked to accept; otherwise the final (or estimated) amount.
      const amount = Number((b.status === 'DIAGNOSED_QUOTED' ? b.quotedAmount : (b.finalAmount || b.quotedAmount)) || 0) || 0;
      const spec = detail.specifications && typeof detail.specifications === 'object' ? detail.specifications : {};
      const qty = Number(spec.quantity) || 0;
      const qtyText = qty > 0 ? `${qty} ${spec.unit === 'kg' ? 'kg (approx.)' : qty === 1 ? 'item' : 'items'}` : '';
      const history: any[] = Array.isArray(detail.trackingHistory) ? detail.trackingHistory : [];
      const busy = bookingBusyId === bid;
      const closed = !isOpen;
      return (
        <StaggeredSection key={bid} delay={Math.min(idx % 10, 6) * 60} direction="up">
          {idx === 0 ? <SectionTitle title="Service bookings" count={openBookings > 0 ? `${openBookings} open` : undefined} top={2} /> : null}
          <ScalePressable
            style={[st.card, { backgroundColor: cardBg, borderColor: border }, lift]}
            onPress={() => toggleBooking(bid)}
            accessibilityLabel={`${b.title || 'Service booking'}, ${serviceStatusLabel(b.status)}${amount > 0 ? `, ${formatINR(amount)}` : ''}`}
            accessibilityHint={isExpanded ? 'Hides booking details' : 'Shows booking details'}
            accessibilityState={{ expanded: isExpanded }}
          >
            <View style={st.cardHeader}>
              <View style={[st.cardImg, { backgroundColor: d.soft, alignItems: 'center', justifyContent: 'center', marginRight: 12 }]}>
                <Ionicons name={b.status === 'CANCELLED' ? 'close-circle-outline' : 'construct-outline'} size={22} color={closed ? dl.muteInk : goldColor} />
              </View>
              <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                <Text style={[st.restaurantName, { color: txt, fontSize: 16 }]} numberOfLines={2}>{b.title || 'Service booking'}</Text>
                <Text style={{ fontSize: 12, color: txtSec, fontWeight: '500', lineHeight: 17 }} numberOfLines={2}>
                  {[`Booking #${shortRef(bid)}`, b.pickupSlot, formatWhen(b.createdAt)].filter(Boolean).join(' · ')}
                </Text>
                <View style={[st.statusPill, { backgroundColor: closed ? dl.mute : dl.soft }]}>
                  {closed ? (
                    <Ionicons name={b.status === 'CANCELLED' ? 'close' : 'checkmark'} size={12} color={dl.muteInk} />
                  ) : <View style={[st.liveDot, { backgroundColor: goldColor }]} />}
                  <Text style={[st.statusPillText, { color: closed ? dl.muteInk : goldColor }]}>{serviceStatusLabel(b.status)}</Text>
                </View>
              </View>
              <View style={{ alignItems: 'flex-end', alignSelf: 'flex-start' }}>
                {amount > 0 ? (
                  <Text style={[st.price, { color: txt }]}>{formatINR(amount)}</Text>
                ) : (
                  <Text style={{ fontSize: 12, color: txtSec, fontWeight: '700', marginTop: 4 }}>Quote pending</Text>
                )}
                {amount > 0 && b.status !== 'COMPLETED' ? (
                  <Text style={{ fontSize: 11, color: txtSec, fontWeight: '600', marginTop: 2 }}>Estimate</Text>
                ) : null}
              </View>
            </View>

            {/* Quote waiting for the student, and who will call (the partner or the Zenvy team) */}
            {b.status === 'DIAGNOSED_QUOTED' && Number(b.quotedAmount) > 0 && (
              <View style={[st.quotePill, { borderColor: goldColor, backgroundColor: d.soft }]}>
                <Ionicons name="pricetag-outline" size={14} color={goldColor} />
                <Text style={[st.quotePillText, { color: txt }]}>Quote ready: {formatINR(b.quotedAmount)}. Approve it to go ahead.</Text>
              </View>
            )}
            {isOpen && (
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 10 }}>
                <Ionicons name="call-outline" size={13} color={txtSec} style={{ marginTop: 2 }} />
                <Text style={[st.callLine, { color: txtSec, marginTop: 0, flex: 1 }]}>
                  {callerLine(detail)}
                </Text>
              </View>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
              <TouchableOpacity
                style={{ minHeight: 40, justifyContent: 'center' }}
                onPress={() => router.push(`/service-booking/${bid}` as any)}
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 12 }}
                accessibilityRole="button"
                accessibilityLabel={`Track booking ${shortRef(bid)}`}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Text style={{ fontSize: 13, fontWeight: '800', color: goldColor }}>Track booking</Text><SymbolIcon name="chevron-forward" style={{ fontSize: 13, fontWeight: '700', color: goldColor }} scale={1} /></View>
              </TouchableOpacity>
              <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color={txtSec} />
            </View>

            {isExpanded && (
              <View style={[st.details, { borderTopColor: divider }]}>
                {detail.description ? (
                  <Text style={{ fontSize: 12.5, color: txtSec, fontWeight: '500', lineHeight: 18, marginBottom: 8 }}>{detail.description}</Text>
                ) : null}
                {qtyText || detail.hostelBlock || detail.roomNumber ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                    <Ionicons name="location-outline" size={13} color={goldColor} />
                    <Text style={{ fontSize: 12, color: txt, fontWeight: '700', flex: 1 }}>
                      {[qtyText, [detail.hostelBlock, detail.roomNumber ? `Room ${detail.roomNumber}` : ''].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                ) : null}
                {/* Timeline: real dots joined by a thin line; the latest stage is the accent one. */}
                {history.map((h: any, i: number) => {
                  const last = i === history.length - 1;
                  return (
                    <View key={`h-${i}`} style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={{ alignItems: 'center', width: 12 }}>
                        <View style={[st.tlDot, { backgroundColor: last ? goldColor : 'transparent', borderColor: last ? goldColor : txtSec }]} />
                        {!last ? <View style={[st.tlLine, { backgroundColor: divider }]} /> : null}
                      </View>
                      <View style={{ flex: 1, paddingBottom: last ? 4 : 12 }}>
                        <Text style={{ fontSize: 12.5, color: txt, fontWeight: last ? '800' : '600' }}>{serviceStatusLabel(h.stage)}</Text>
                        {h.note ? <Text style={{ fontSize: 12, color: txtSec, fontWeight: '500', lineHeight: 17 }}>{h.note}</Text> : null}
                        <Text style={{ fontSize: 11.5, color: txtSec, fontWeight: '500', marginTop: 1 }}>{formatWhen(h.timestamp)}</Text>
                      </View>
                    </View>
                  );
                })}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                  <Ionicons name={b.paymentMethod === 'Wallet' ? 'wallet-outline' : 'cash-outline'} size={14} color={txtSec} />
                  <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600' }}>
                    {b.paymentMethod === 'Wallet' ? 'Pay from ZenWe Wallet' : 'Pay in cash when the job is done'}
                  </Text>
                </View>
                {b.status === 'DIAGNOSED_QUOTED' && (
                  <ActionPressable style={{ borderRadius: 16, overflow: 'hidden', marginTop: 12, opacity: busy ? 0.7 : 1 }} onPress={() => { if (!busy) acceptQuote(b); }} sound="click" accessibilityRole="button" accessibilityLabel={`Accept quote of ${formatINR(b.quotedAmount)}`} accessibilityState={{ busy, disabled: busy }}>
                    <LinearGradient colors={[d.acc, d.acc]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.trackBtnGradient}>
                      {busy ? <ActivityIndicator size="small" color={d.onAcc} /> : <Text style={[st.trackBtnText, { color: d.onAcc }]}>Accept quote · {formatINR(b.quotedAmount)}</Text>}
                    </LinearGradient>
                  </ActionPressable>
                )}
                {isOpen && !PICKED_UP_STATUSES.includes(b.status) && (
                  <TouchableOpacity
                    disabled={busy}
                    style={[st.dangerBtn, { borderColor: danger, backgroundColor: isDark ? 'rgba(248,113,113,0.08)' : 'rgba(220,38,38,0.05)' }, busy && { opacity: 0.6 }]}
                    onPress={() => cancelBooking(b)}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel booking"
                    accessibilityState={{ disabled: busy, busy }}
                  >
                    {busy ? <ActivityIndicator size="small" color={danger} /> : (
                      <Text style={{ fontSize: 13, fontWeight: '700', color: danger, letterSpacing: 0.2 }}>Cancel booking</Text>
                    )}
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={st.helpLink} onPress={() => router.push({ pathname: '/support', params: { bookingId: bid } } as any)} accessibilityRole="button" accessibilityLabel="Get help with this booking">
                  <Ionicons name="help-buoy-outline" size={14} color={goldColor} />
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: goldColor }}>Need help with this booking?</Text>
                  <SymbolIcon name="chevron-forward" style={{ fontSize: 12, fontWeight: '600', color: goldColor }} scale={1} />
                </TouchableOpacity>
              </View>
            )}
          </ScalePressable>
        </StaggeredSection>
      );
    });
  };

  return (
    <View style={[st.container, { paddingTop: 0, backgroundColor: bg }]}>
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScrollEvent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={goldColor} colors={[d.acc]} progressBackgroundColor={isDark ? d.card : '#FFFFFF'} />
        }
      >
        <View style={{ backgroundColor: d.top, paddingTop: topPad + 8, paddingBottom: 14, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginBottom: 14 }}>
          <TabBackButton />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" style={[st.pageTitle, { color: d.dk, paddingHorizontal: 0, marginBottom: 0 }]} numberOfLines={1}>Your orders</Text>
            {/* Only a real count: the line is hidden when nothing is on the way. */}
            {activeCount > 0 ? (
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: d.dk, opacity: 0.72, marginTop: 1 }} numberOfLines={1}>
                {activeCount === 1 ? '1 order on the way' : `${activeCount} orders on the way`}
              </Text>
            ) : null}
          </View>
        </View>

        <View accessibilityRole="tablist" style={[st.filterRow, { flexWrap: 'nowrap', gap: 4, marginHorizontal: 16, paddingHorizontal: 4, paddingVertical: 4, marginBottom: 0, borderRadius: 999, backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.65)' }]}>
          {['ALL', 'ACTIVE', 'PAST', 'SERVICES'].map((f) => {
            const isActive = filter === f;
            const badge = f === 'ACTIVE' ? activeCount : f === 'SERVICES' ? openBookings : 0;
            return (
              <TouchableOpacity
                key={f}
                activeOpacity={0.8}
                style={[
                  st.filterBtn,
                  {
                    backgroundColor: isActive ? d.card : 'transparent',
                    borderColor: 'transparent'
                  },
                  { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, flexDirection: 'row', gap: 5 },
                  isActive && { shadowColor: d.acc, shadowOpacity: isDark ? 0 : 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
                ]}
                onPress={() => { if (filter !== f) { smoothLayout(); setFilter(f as any); } }}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={badge > 0 ? `${FILTER_LABEL[f]}, ${badge}` : FILTER_LABEL[f]}
              >
                <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[
                  st.filterBtnText,
                  { color: isActive ? d.acc : d.dk, opacity: isActive ? 1 : 0.78, fontWeight: isActive ? '800' : '600' }
                ]}>
                  {FILTER_LABEL[f] || f}
                </Text>
                {badge > 0 ? (
                  <View style={[st.tabBadge, { backgroundColor: isActive ? d.acc : (isDark ? 'rgba(255,255,255,0.12)' : d.soft) }]}>
                    <Text maxFontSizeMultiplier={1.2} style={[st.tabBadgeText, { color: isActive ? d.onAcc : d.acc }]}>{badge > 9 ? '9+' : badge}</Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
        </View>

        {/* In-Campus bookings (pickup at a campus stall): status, next step, the pickup code, and closed ones under Past. */}
        {filter !== 'SERVICES' && (
          <CbOrdersSection filter={filter as 'ALL' | 'ACTIVE' | 'PAST'} txt={txt} txtSec={txtSec} cardBg={cardBg} border={border} accent={goldColor} lift={lift} />
        )}

        {filter !== 'SERVICES' && orders.length > 0 && (
          <View style={[st.orderSearch, { backgroundColor: cardBg, borderColor: searchFocused ? d.acc : border }, lift]}>
            <Ionicons name="search-outline" size={16} color={searchFocused ? d.acc : txtSec} />
            <TextInput
              value={orderSearch}
              onChangeText={setOrderSearch}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              placeholder="Search by store, dish or order ID"
              placeholderTextColor={txtSec}
              selectionColor={d.acc}
              cursorColor={d.acc}
              style={[st.orderSearchInput, { color: txt }]}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              maxLength={60}
              accessibilityLabel="Search your orders"
            />
            {searching ? <ActivityIndicator size="small" color={d.acc} accessibilityLabel="Searching" /> : !!orderSearch && (
              <TouchableOpacity onPress={() => setOrderSearch('')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={18} color={txtSec} />
              </TouchableOpacity>
            )}
          </View>
        )}
        {/* How many orders the search found (real count of the filtered list). */}
        {filter !== 'SERVICES' && !!searchQ && !searching && visibleOrders.length > 0 ? (
          <Text accessibilityLiveRegion="polite" style={{ marginHorizontal: 20, marginTop: -6, marginBottom: 10, fontSize: 12, fontWeight: '600', color: txtSec }}>
            {visibleOrders.length === 1 ? '1 order matches' : `${visibleOrders.length} orders match`}
          </Text>
        ) : null}

        {filter === 'SERVICES' ? renderServices() : null}

        {filter !== 'SERVICES' && error && orders.length > 0 && !loading ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => fetchOrders('silent')}
            style={[st.refreshError, { backgroundColor: isDark ? 'rgba(248,113,113,0.12)' : 'rgba(220,38,38,0.06)', borderColor: isDark ? 'rgba(248,113,113,0.25)' : 'rgba(220,38,38,0.16)' }]}
            accessibilityRole="button"
            accessibilityLabel="Couldn't refresh your orders. Tap to try again."
          >
            <Ionicons name="cloud-offline-outline" size={15} color={danger} />
            <Text style={{ color: danger, fontSize: 12.5, fontWeight: '700', flex: 1 }}>
              Couldn't refresh your orders.
            </Text>
            <Text style={{ color: danger, fontSize: 12.5, fontWeight: '800' }}>Try again</Text>
          </TouchableOpacity>
        ) : null}

        {filter === 'SERVICES' ? null : loading ? (
          <View style={{ paddingHorizontal: 16, gap: 12 }} accessible accessibilityLabel="Loading your orders">
            <ShimmerCard />
            <ShimmerCard />
            <ShimmerCard />
          </View>
        ) : error && orders.length === 0 ? (
          <View style={[st.emptyBox, { backgroundColor: cardBg, borderColor: border }, lift]}>
            <EmptyIcon name="cloud-offline-outline" />
            <Text accessibilityRole="header" style={[st.emptyTitle, { color: txt }]}>Couldn't load your orders</Text>
            <Text style={[st.emptyDesc, { color: txtSec }]}>
              {error}
            </Text>
            <TouchableOpacity
              style={[st.browseBtn, { backgroundColor: d.acc, shadowColor: d.acc }]}
              activeOpacity={0.85}
              onPress={() => fetchOrders('initial')}
              accessibilityRole="button"
              accessibilityLabel="Try loading orders again"
            >
              <Ionicons name="refresh" size={15} color={d.onAcc} />
              <Text style={[st.browseBtnText, { color: d.onAcc }]}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : orders.length === 0 ? (
          <View style={[st.emptyBox, { backgroundColor: cardBg, borderColor: border }, lift]}>
            <EmptyIcon name="receipt-outline" />
            <Text accessibilityRole="header" style={[st.emptyTitle, { color: txt }]}>No orders yet</Text>
            <Text style={[st.emptyDesc, { color: txtSec }]}>
              Your food and grocery orders will live here, with live tracking and one-tap reorder.
            </Text>
            <TouchableOpacity
              style={[st.browseBtn, { backgroundColor: d.acc, shadowColor: d.acc }]}
              activeOpacity={0.85}
              onPress={() => router.push('/(tabs)' as any)}
              accessibilityRole="button"
              accessibilityLabel="See places delivering to campus"
            >
              <Text style={[st.browseBtnText, { color: d.onAcc }]}>See places delivering to campus</Text>
              <Ionicons name="arrow-forward" size={15} color={d.onAcc} />
            </TouchableOpacity>
          </View>
        ) : !loading && visibleOrders.length === 0 ? (
          <View style={[st.emptyBox, { backgroundColor: cardBg, borderColor: border }, lift]}>
            <EmptyIcon name={searchQ ? 'search-outline' : filter === 'ACTIVE' ? 'bicycle-outline' : 'document-text-outline'} />
            <Text accessibilityRole="header" style={[st.emptyTitle, { color: txt }]}>
              {searchQ ? 'No matching orders' : filter === 'ACTIVE' ? 'Nothing on the way' : 'No past orders'}
            </Text>
            <Text style={[st.emptyDesc, { color: txtSec }]}>
              {searchQ
                ? `No ${filter === 'ACTIVE' ? 'active ' : filter === 'PAST' ? 'past ' : ''}orders match "${orderSearch.trim()}". Try a store name, a dish or an order ID.`
                : filter === 'ACTIVE'
                ? 'You have no orders on the way right now. Your next one will show up here with its live status.'
                : 'Delivered and cancelled orders will show up here.'}
            </Text>
            <TouchableOpacity
              style={[st.browseBtn, { backgroundColor: d.acc, shadowColor: d.acc }]}
              activeOpacity={0.85}
              onPress={() => searchQ ? setOrderSearch('') : filter === 'ACTIVE' ? router.push('/(tabs)' as any) : (smoothLayout(), setFilter('ALL'))}
              accessibilityRole="button"
            >
              <Text style={[st.browseBtnText, { color: d.onAcc }]}>
                {searchQ ? 'Clear search' : filter === 'ACTIVE' ? 'See places delivering to campus' : 'See all orders'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {filter !== 'SERVICES' && !loading && [...visibleOrders].sort((a, b) => (Number(isActiveStatus(b.status)) - Number(isActiveStatus(a.status)))).slice(0, orderLimit).map((o, idx, arr) => {
          const id = orderCode(o);
          // onTheWayHeading (owner, 10 Nov 2026): "On the way" above the live orders, "Earlier" above the rest.
          // Counts come from the whole filtered list (not just the cards mounted so far) and read "1 order", never "1 orders".
          const liveHere = isActiveStatus(o.status);
          const liveTotal = visibleOrders.filter((x) => isActiveStatus(x.status)).length;
          const pastTotal = visibleOrders.length - liveTotal;
          const headingHere = (idx === 0 || isActiveStatus(arr[idx - 1].status) !== liveHere)
            ? (liveHere ? { title: 'On the way', count: `${liveTotal} active` } : { title: 'Earlier', count: plural(pastTotal, 'order') })
            : null;
          const isExpanded = expanded === (o._id || o.id);
          const orderItems: any[] = parseItems(o.items);
          const breakdown = parseBreakdown(o.priceBreakdown);
          const charged = amountCharged(o);
          const restaurantName = o.restaurantName || o.restaurant?.name || (o.category === 'Mega Basket' ? 'Shopping list' : 'ZenWe order');
          const needsRating = o.status === 'Delivered' && o.rating == null;
          // Customer cancels carry no reason (or the default one); store / system cancels explain themselves.
          const cancelReason = o.status === 'Cancelled' && typeof o.cancellationReason === 'string'
            && o.cancellationReason.trim() && !/by customer|by user/i.test(o.cancellationReason)
            ? o.cancellationReason.trim()
            : null;
          // The server sends deliveryPin = null for stall (vendor-delivered) orders, so this card only shows for rider handovers.
          const showPin = !!o.deliveryPin && PIN_STATUSES.includes(o.status);
          const subtotal = Number(breakdown?.subtotal ?? o.totalPrice ?? 0) || 0;
          const deliveryFee = Number(breakdown?.deliveryFee ?? o.deliveryFee ?? 0) || 0;
          const platformFee = Number(breakdown?.platformFee ?? o.platformFee ?? 0) || 0;
          const discounts: any[] = Array.isArray(breakdown?.discounts)
            ? breakdown.discounts.filter((d: any) => Number(d?.amount) > 0)
            : [
                ...(Number(o.batchDiscount) > 0 ? [{ label: 'Shared delivery discount', amount: Number(o.batchDiscount) }] : []),
                ...(Number(o.gateDiscount) > 0 ? [{ label: 'Member discount', amount: Number(o.gateDiscount) }] : []),
              ];
          const paymentLabel = o.paymentMethod === 'Wallet' ? 'Paid from ZenWe Wallet' : o.paymentMethod === 'COD' ? 'Cash on Delivery' : null;
          const oid = String(o._id || o.id);
          const isCancelled = o.status === 'Cancelled';
          const storeGone = storeGoneFromOrder(o) || goneStores.has(storeIdOf(o));
          const slotText = orderSlotLabel(o);
          const statusNote = STATUS_NOTE[o.status as string] || null;
          // Another card's reorder is running: this card's Reorder waits (handleReorder ignores it anyway).
          const reorderBlocked = !!reorderingId && reorderingId !== (o._id || o.id);

          // Entry delay capped: cards that mount later (paging, "Load older", a filter) waited idx x 80 ms invisible.
          return (
            <StaggeredSection key={o._id || o.id} delay={Math.min(idx % 10, 6) * 60} direction="up">
              {headingHere ? (
                <SectionTitle title={headingHere.title} count={headingHere.count} top={idx === 0 ? 2 : 12} />
              ) : null}
              <ScalePressable
                style={[st.card, { backgroundColor: cardBg, borderColor: liveHere ? d.line : border }, lift]}
                onPress={() => toggleExpand(o._id || o.id)}
                accessibilityLabel={`${restaurantName}, ${statusLabel(o.status)}, ${formatINR(charged)}, order ${id}`}
                accessibilityHint={isExpanded ? 'Hides order details' : 'Shows order details'}
                accessibilityState={{ expanded: isExpanded }}
              >
              {/* orderCardReplica (owner, 10 Nov 2026) */}
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                {(() => {
                  const img = o.restaurant?.image || o.restaurant?.imageUrl || o.restaurant?.logo || o.restaurantImage || null;
                  return img ? (
                    <Image source={{ uri: String(img) }} resizeMode="cover" style={[st.cardImg, { backgroundColor: dl.soft, borderColor: divider, opacity: isCancelled ? 0.55 : 1 }]} accessibilityIgnoresInvertColors />
                  ) : (
                    <View style={[st.cardImg, { backgroundColor: dl.soft, borderColor: divider, alignItems: 'center', justifyContent: 'center' }]}>
                      <Ionicons name={o.category === 'Mega Basket' ? 'basket-outline' : 'storefront-outline'} size={22} color={isCancelled ? dl.muteInk : goldColor} />
                    </View>
                  );
                })()}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.restaurantName, { color: txt, fontSize: 16, lineHeight: 20 }]} numberOfLines={2}>{restaurantName}</Text>
                  <Text style={{ fontSize: 12, color: txtSec, marginTop: 2, lineHeight: 16 }} numberOfLines={1}>{[`#${id}`, plural(orderItems.reduce((n: number, it: any) => { const q = Number(it?.quantity); return n + (Number.isInteger(q) && q > 0 ? q : 1); }, 0), 'item'), formatISTDate(o.createdAt)].filter(Boolean).join(' · ')}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 7 }}>
                    <View style={[st.statusPill, { marginTop: 0, backgroundColor: liveHere ? dl.soft : dl.mute }]}>
                      {liveHere ? <View style={[st.liveDot, { backgroundColor: goldColor }]} /> : (
                        <Ionicons name={o.status === 'Delivered' ? 'checkmark' : 'close'} size={12} color={dl.muteInk} />
                      )}
                      <Text style={[st.statusPillText, { color: liveHere ? goldColor : dl.muteInk }]}>{statusLabel(o.status)}</Text>
                    </View>
                    {/* Campus delivery-slot pill: only when the order really has a slot. */}
                    {!!slotText && !isCancelled ? (
                      <View style={[st.slotPill, { borderColor: dl.line }]}>
                        <Ionicons name="time-outline" size={11} color={txtSec} />
                        <Text style={[st.slotPillText, { color: txt }]} numberOfLines={1}>{slotText}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end', alignSelf: 'flex-start' }}>
                  {/* A cancelled order's amount is struck through: nothing was taken (Cash) or it was refunded (Wallet). */}
                  <Text style={[st.price, { color: isCancelled ? txtSec : txt }, isCancelled && { textDecorationLine: 'line-through' }]}>{formatINR(charged)}</Text>
                  {paymentLabel ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3 }}>
                      <Ionicons name={o.paymentMethod === 'COD' ? 'cash-outline' : 'wallet-outline'} size={11} color={txtSec} />
                      <Text style={{ fontSize: 11, color: txtSec, fontWeight: '600' }} numberOfLines={1}>
                        {isCancelled && o.paymentMethod === 'Wallet' ? 'Refunded' : o.paymentMethod === 'COD' ? 'Cash' : 'Wallet'}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {/* v7ProgressBar: the replica's live block (light mode) */}
              {liveHere && !isExpanded ? (() => {
                // Owner, 10 Nov 2026: five steps - Order placed, Order confirmed, Preparing, On the way, Delivered.
                const stage = stageOf(o.status);
                return (
                  <View style={{ marginTop: 14 }}>
                    <View style={{ flexDirection: 'row', gap: 4 }} accessible accessibilityLabel={`Step ${stage + 1} of 5: ${STAGE_LABELS[stage]}`}>
                      {STAGE_LABELS.map((l, i) => (
                        <View key={l} style={{ flex: 1, height: 4, borderRadius: 3, backgroundColor: dl.track, overflow: 'hidden' }}>
                          {/* Reached steps are full bars; nothing is drawn towards a step that has not happened. */}
                          {i < stage ? <View style={{ flex: 1, backgroundColor: goldColor }} /> : i === stage ? <FillIn color={goldColor} delay={150} /> : null}
                        </View>
                      ))}
                    </View>
                    <View style={{ flexDirection: 'row', gap: 4, marginTop: 6 }} importantForAccessibility="no-hide-descendants">
                      {STAGE_LABELS.map((l, i) => <Text key={l} numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ flex: 1, textAlign: 'center', fontSize: 10, lineHeight: 12.5, fontWeight: i === stage ? '800' : '600', color: i === stage ? goldColor : txtSec, opacity: i > stage ? 0.7 : 1 }}>{l}</Text>)}
                    </View>
                    {statusNote ? (
                      <Text style={{ fontSize: 12, color: txtSec, fontWeight: '500', lineHeight: 17, marginTop: 10 }}>{statusNote}</Text>
                    ) : null}
                    {showPin ? (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={(e) => { e.stopPropagation?.(); copyText(`pin-${oid}`, String(o.deliveryPin)); }}
                        style={[st.pinStrip, { backgroundColor: dl.soft, borderColor: dl.line }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Delivery PIN ${spacedDigits(o.deliveryPin)}. Tap to copy.`}
                      >
                        <Ionicons name="key-outline" size={16} color={goldColor} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 12, fontWeight: '800', color: dl.dk }}>Delivery PIN</Text>
                          <Text style={{ fontSize: 11.5, color: dl.dk, opacity: 0.78 }}>{copiedKey === `pin-${oid}` ? 'Copied' : 'Share it with your rider at handover only'}</Text>
                        </View>
                        <Text style={{ fontSize: 24, fontWeight: '900', letterSpacing: 5, color: goldColor, fontVariant: ['tabular-nums'] }}>{o.deliveryPin}</Text>
                      </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={(e) => { e.stopPropagation?.(); router.push(`/tracking/${oid}` as any); }}
                      style={[st.primaryBtn, { backgroundColor: goldColor }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Track order from ${restaurantName}`}
                    >
                      <Ionicons name="navigate-outline" size={16} color={dl.onAcc} />
                      <Text style={{ color: dl.onAcc, fontSize: 14, fontWeight: '800' }}>Track order</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={(e) => { e.stopPropagation?.(); toggleExpand(o._id || o.id); }}
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 4, minHeight: 36 }}
                      accessibilityRole="button"
                      accessibilityLabel="Show order details"
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: goldColor }}>Order details</Text>
                      <Ionicons name="chevron-down" size={13} color={goldColor} />
                    </TouchableOpacity>
                  </View>
                );
              })() : null}
              {!liveHere && !isExpanded ? (
                <View style={{ marginTop: 12 }}>
                  {cancelReason ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                      <Ionicons name="information-circle-outline" size={14} color={danger} />
                      <Text style={{ flex: 1, fontSize: 12, color: danger, fontWeight: '600' }} numberOfLines={1}>{cancelReason}</Text>
                    </View>
                  ) : null}
                  {needsRating ? (
                    <TouchableOpacity
                      onPress={(e) => { e.stopPropagation?.(); router.push(`/tracking/${oid}` as any); }}
                      style={[st.rateRow, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : dl.page, borderColor: dl.line }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Rate your order from ${restaurantName}`}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: '800', color: txt }}>How was it?</Text>
                        <Text style={{ fontSize: 11.5, fontWeight: '500', color: txtSec, marginTop: 1 }}>Rate this order</Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 3 }}>
                        {[0, 1, 2, 3, 4].map((i) => <Ionicons key={i} name="star-outline" size={18} color={isDark ? 'rgba(255,255,255,0.45)' : '#C9C3B8'} />)}
                      </View>
                    </TouchableOpacity>
                  ) : o.rating != null ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginBottom: 10 }} accessible accessibilityLabel={`You rated this order ${Number(o.rating)} out of 5`}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: txtSec, marginRight: 4 }}>You rated</Text>
                      {[1, 2, 3, 4, 5].map((i) => <Ionicons key={i} name="star" size={14} color={i <= Number(o.rating) ? STAR_GOLD : starOff} />)}
                    </View>
                  ) : null}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {!storeGone ? (
                      <TouchableOpacity
                        onPress={(e) => { e.stopPropagation?.(); handleReorder(o); }}
                        disabled={reorderBlocked}
                        style={[st.softBtn, { backgroundColor: dl.soft }, reorderBlocked && { opacity: 0.5 }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Reorder from ${restaurantName}`}
                        accessibilityState={{ busy: reorderingId === (o._id || o.id), disabled: reorderBlocked }}
                      >
                        {reorderingId === (o._id || o.id) ? <ActivityIndicator size="small" color={goldColor} /> : (
                          <>
                            <Ionicons name="refresh" size={15} color={goldColor} />
                            <Text style={{ color: goldColor, fontSize: 13, fontWeight: '800' }}>Reorder</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                      onPress={(e) => { e.stopPropagation?.(); toggleExpand(o._id || o.id); }}
                      style={[st.softBtn, { backgroundColor: storeGone ? dl.soft : 'transparent', borderWidth: storeGone ? 0 : 1, borderColor: dl.line }]}
                      accessibilityRole="button"
                      accessibilityLabel="Show order details"
                    >
                      <Text style={{ color: goldColor, fontSize: 13, fontWeight: '800' }}>Details</Text>
                      <Ionicons name="chevron-down" size={14} color={goldColor} />
                    </TouchableOpacity>
                  </View>
                  {storeGone ? (
                    <Text style={{ fontSize: 11.5, color: txtSec, fontWeight: '500', marginTop: 8, textAlign: 'center' }}>{STORE_GONE_TEXT}</Text>
                  ) : null}
                </View>
              ) : null}

              {isExpanded && (
                <View style={[st.details, { borderTopColor: divider }]}>
                  {showPin && (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => copyText(`pin-${oid}`, String(o.deliveryPin))}
                      style={[st.otpSection, { borderColor: d.line, backgroundColor: d.soft }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Delivery PIN ${spacedDigits(o.deliveryPin)}. Tap to copy.`}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '800', color: goldColor, letterSpacing: 0.3, marginBottom: 4 }}>Delivery PIN</Text>
                      <View style={st.otpBox}>
                        <Text style={[st.otpText, { color: goldColor }]}>{o.deliveryPin}</Text>
                        <Text style={{ flex: 1, fontSize: 12, color: txtSec, fontWeight: '600', lineHeight: 16 }}>
                          {copiedKey === `pin-${oid}` ? 'Copied' : 'Share this PIN with your rider at handover only. Tap to copy.'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  )}
                  {cancelReason ? (
                    <View style={[st.reasonBox, { backgroundColor: isDark ? 'rgba(248,113,113,0.1)' : 'rgba(220,38,38,0.06)' }]}>
                      <Ionicons name="information-circle-outline" size={15} color={danger} />
                      <Text style={{ flex: 1, fontSize: 12, color: danger, fontWeight: '700', lineHeight: 17 }}>{cancelReason}</Text>
                    </View>
                  ) : null}
                  {/* Order ID with one-tap copy (support asks for it), and when it was placed. */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 8 }}>
                    <Text style={{ flex: 1, fontSize: 12, color: txtSec, fontWeight: '500' }} numberOfLines={1}>
                      {o.createdAt ? `Placed ${formatISTDateTime(o.createdAt)}` : `Order #${id}`}
                    </Text>
                    <TouchableOpacity
                      onPress={() => copyText(`id-${oid}`, id)}
                      style={[st.copyChip, { borderColor: dl.line }]}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Copy order ID ${id}`}
                    >
                      <Ionicons name={copiedKey === `id-${oid}` ? 'checkmark' : 'copy-outline'} size={12} color={goldColor} />
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: goldColor }}>{copiedKey === `id-${oid}` ? 'Copied' : `#${id}`}</Text>
                    </TouchableOpacity>
                  </View>
                  {orderItems.length === 0 ? (
                    <Text style={{ fontSize: 12, color: txtSec, fontWeight: '500', marginBottom: 4 }}>Item details aren't available for this order.</Text>
                  ) : null}
                  {orderItems.map((item: any, i: number) => {
                    const qty = Number(item.quantity) || 1;
                    const line = Number(item.lineTotal ?? (Number(item.unitPrice ?? item.price ?? 0) * qty)) || 0;
                    const picks = orderPicksText(item.customizations);
                    return (
                      <View key={`${item?.name || 'item'}-${i}`} style={st.itemRow}>
                        <View style={{ flex: 1, marginRight: 8, flexDirection: 'row', gap: 6 }}>
                          <Text style={{ fontSize: 12.5, color: goldColor, fontWeight: '800', minWidth: 22, fontVariant: ['tabular-nums'] }}>{qty}×</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 12.5, color: txt, fontWeight: '600' }} numberOfLines={2}>{item.name}</Text>
                            {picks ? <Text style={{ fontSize: 11, color: txtSec, marginTop: 1 }} numberOfLines={2}>{picks}</Text> : null}
                          </View>
                        </View>
                        {line > 0 ? <Text style={billValue(txt)}>{formatINR(line)}</Text> : null}
                      </View>
                    );
                  })}
                  <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: divider }}>
                    <View style={st.itemRow}>
                      <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600' }}>Item total</Text>
                      <Text style={billValue(txtSec)}>{formatINR(subtotal)}</Text>
                    </View>
                    {deliveryFee > 0 && (
                      <View style={st.itemRow}>
                        <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600' }}>Delivery fee</Text>
                        <Text style={billValue(txtSec)}>{formatINR(deliveryFee)}</Text>
                      </View>
                    )}
                    {platformFee > 0 && (
                      <View style={st.itemRow}>
                        <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600' }}>Platform fee</Text>
                        <Text style={billValue(txtSec)}>{formatINR(platformFee)}</Text>
                      </View>
                    )}
                    {discounts.map((dc: any, i: number) => (
                      <View key={`d-${i}`} style={st.itemRow}>
                        <Text style={{ fontSize: 12, color: goldColor, fontWeight: '600', flex: 1, marginRight: 8 }} numberOfLines={1}>{plainDiscountLabel(dc.label)}</Text>
                        <Text style={billValue(goldColor)}>{formatINR(-Math.abs(Number(dc.amount)))}</Text>
                      </View>
                    ))}
                    <View style={[st.itemRow, { marginTop: 4, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: divider }]}>
                      <Text style={{ fontSize: 14, color: txt, fontWeight: '800' }}>{isCancelled ? 'Order total' : 'Total'}</Text>
                      <Text style={{ fontSize: 14, color: txt, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{formatINR(charged)}</Text>
                    </View>
                    {paymentLabel && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                        <Ionicons name={o.paymentMethod === 'COD' ? 'cash-outline' : 'wallet-outline'} size={13} color={txtSec} />
                        <Text style={{ flex: 1, fontSize: 12, color: txtSec, fontWeight: '600' }}>
                          {paymentLabel}
                          {isCancelled && o.paymentMethod === 'Wallet' ? ' · refunded to Wallet' : ''}
                          {isCancelled && o.paymentMethod === 'COD' ? ' · no payment taken' : ''}
                        </Text>
                      </View>
                    )}
                    {typeof o.deliveryAddress === 'string' && o.deliveryAddress.trim() ? (
                      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 6 }}>
                        <Ionicons name="location-outline" size={13} color={txtSec} style={{ marginTop: 1 }} />
                        <Text style={{ flex: 1, fontSize: 12, color: txtSec, fontWeight: '500', lineHeight: 17 }} numberOfLines={2}>{o.deliveryAddress.trim()}</Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, marginTop: 6 }}>
                    <TouchableOpacity
                      style={st.helpLink}
                      onPress={() => router.push({ pathname: '/support', params: { orderId: oid, orderCode: o.orderCode || '' } } as any)}
                      accessibilityRole="button"
                      accessibilityLabel="Get help with this order"
                    >
                      <Ionicons name="help-buoy-outline" size={14} color={goldColor} />
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: goldColor }}>Need help?</Text>
                      <SymbolIcon name="chevron-forward" style={{ fontSize: 12, fontWeight: '600', color: goldColor }} scale={1} />
                    </TouchableOpacity>
                    {needsRating && (
                      <TouchableOpacity
                        style={st.helpLink}
                        onPress={() => router.push(`/tracking/${oid}` as any)}
                        accessibilityRole="button"
                        accessibilityLabel="Rate this order"
                      >
                        <Ionicons name="star-outline" size={14} color={goldColor} />
                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: goldColor }}>Rate this order</Text>
                        <SymbolIcon name="chevron-forward" style={{ fontSize: 12, fontWeight: '600', color: goldColor }} scale={1} />
                      </TouchableOpacity>
                    )}
                  </View>
                  {liveHere ? (
                    <ActionPressable style={{ borderRadius: 16, overflow: 'hidden', marginTop: 12 }} onPress={() => router.push(`/tracking/${oid}` as any)} sound="click" accessibilityRole="button" accessibilityLabel={`Track order from ${restaurantName}`}>
                      <LinearGradient
                        colors={[goldColor, goldColor]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[st.trackBtnGradient, { flexDirection: 'row', gap: 6 }]}
                      >
                        <Ionicons name="navigate-outline" size={16} color={dl.onAcc} />
                        <Text style={[st.trackBtnText, { color: dl.onAcc }]}>Track order</Text>
                      </LinearGradient>
                    </ActionPressable>
                  ) : storeGone ? (
                    <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600', marginTop: 12, textAlign: 'center' }}>{STORE_GONE_TEXT}</Text>
                  ) : (
                    <ActionPressable style={{ borderRadius: 16, overflow: 'hidden', marginTop: 12, opacity: reorderBlocked ? 0.5 : 1 }} onPress={() => { if (!reorderBlocked) handleReorder(o); }} sound="click" accessibilityRole="button" accessibilityLabel={`Reorder from ${restaurantName}`}>
                      <LinearGradient
                        colors={[goldColor, goldColor]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[st.trackBtnGradient, { flexDirection: 'row', gap: 6 }]}
                      >
                        {reorderingId === (o._id || o.id) ? (
                          <ActivityIndicator size="small" color={dl.onAcc} />
                        ) : (
                          <>
                            <Ionicons name="refresh" size={16} color={dl.onAcc} />
                            <Text style={[st.trackBtnText, { color: dl.onAcc }]}>Reorder</Text>
                          </>
                        )}
                      </LinearGradient>
                    </ActionPressable>
                  )}
                  <TouchableOpacity
                    onPress={() => toggleExpand(o._id || o.id)}
                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 8, minHeight: 36 }}
                    accessibilityRole="button"
                    accessibilityLabel="Hide order details"
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: txtSec }}>Hide details</Text>
                    <Ionicons name="chevron-up" size={13} color={txtSec} />
                  </TouchableOpacity>
                </View>
              )}
            </ScalePressable>
            </StaggeredSection>
          );
        })}
        {filter !== 'SERVICES' && !loading && !searchQ && hasMoreOrders && orderLimit >= visibleOrders.length && (
          <TouchableOpacity
            style={[st.olderBtn, { backgroundColor: cardBg, borderColor: border }, lift, loadingOlder && { opacity: 0.8 }]}
            onPress={loadOlderOrders}
            disabled={loadingOlder}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Show older orders"
            accessibilityState={{ busy: loadingOlder, disabled: loadingOlder }}
          >
            {loadingOlder ? <ActivityIndicator size="small" color={goldColor} /> : (
              <>
                <Ionicons name="time-outline" size={15} color={goldColor} />
                <Text style={[st.olderBtnText, { color: goldColor }]}>Show older orders</Text>
              </>
            )}
          </TouchableOpacity>
        )}
        {/* A quiet end marker once every order is on screen (long lists only). */}
        {filter !== 'SERVICES' && !loading && !searchQ && !hasMoreOrders && visibleOrders.length > 5 && orderLimit >= visibleOrders.length ? (
          <Text style={{ textAlign: 'center', fontSize: 11.5, fontWeight: '600', color: txtSec, marginTop: 6, opacity: 0.8 }}>That's all your orders</Text>
        ) : null}
        <View style={{ height: 110 }} />
      </Animated.ScrollView>
      <StatusBarScrim color={d.top} scrollY={scrollY} />
    </View>
  );
}

const st = StyleSheet.create({
  quotePill: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  quotePillText: { flex: 1, fontSize: 13, fontWeight: '600' },
  callLine: { fontSize: 12, fontWeight: '600', marginTop: 8, lineHeight: 17 },
  container: { flex: 1, paddingTop: Platform.OS === 'android' ? 40 : 50, width: '100%', maxWidth: 600, alignSelf: 'center' },
  pageTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.4, paddingHorizontal: 16, marginBottom: 16 },
  empty: { padding: 40, alignItems: 'center' },
  emptyText: { fontSize: 12, fontWeight: '600' },
  emptyBox: { marginHorizontal: 16, marginTop: 12, paddingVertical: 30, paddingHorizontal: 22, borderRadius: 24, alignItems: 'center', borderWidth: 1, ...SHADOWS.card },
  emptyIcon: { width: 68, height: 68, borderRadius: 34, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 17, fontWeight: '800', marginBottom: 6, textAlign: 'center', letterSpacing: -0.2 },
  emptyDesc: { fontSize: 13, textAlign: 'center', lineHeight: 19, marginBottom: 22, paddingHorizontal: 6, maxWidth: 320 },
  browseBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 22, minHeight: 48, borderRadius: 999, ...SHADOWS.redGlow },
  browseBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800', letterSpacing: 0.1 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, marginBottom: 20, gap: 8 },
  filterBtn: { minHeight: 38, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1 },
  filterBtnText: { fontSize: 13, fontWeight: '600', letterSpacing: 0.1 },
  tabBadge: { minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabBadgeText: { fontSize: 10.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  orderSearch: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 0, marginBottom: 14, paddingHorizontal: 14, height: 46, borderRadius: 999, borderWidth: 1 },
  orderSearchInput: { flex: 1, fontSize: 14, fontWeight: '600', paddingVertical: 0 },
  refreshError: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 14, minHeight: 44, borderRadius: 14, borderWidth: 1 },
  olderBtn: { flexDirection: 'row', gap: 6, justifyContent: 'center', alignSelf: 'center', marginTop: 4, marginBottom: 8, paddingHorizontal: 20, minHeight: 44, minWidth: 180, alignItems: 'center', borderRadius: 999, borderWidth: 1 },
  olderBtnText: { fontSize: 13, fontWeight: '800', letterSpacing: 0.1 },
  cardImg: { width: 56, height: 56, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, marginTop: 7 },
  statusPillText: { fontSize: 11.5, fontWeight: '800' },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  slotPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1, maxWidth: 180 },
  slotPillText: { fontSize: 11, fontWeight: '700', flexShrink: 1 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 18, marginBottom: 10 },
  sectionBar: { width: 4, height: 18, borderRadius: 2 },
  sectionTitle: { flex: 1, fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  countPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  countPillText: { fontSize: 11.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  card: { marginHorizontal: 16, marginBottom: 12, borderRadius: 22, padding: 16, borderWidth: 1, ...SHADOWS.card },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  restaurantName: { fontSize: 15, fontWeight: '800', marginVertical: 2, letterSpacing: -0.2 },
  statusBadge: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  price: { fontSize: 16, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },
  details: { marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  otpSection: { marginBottom: 12, padding: 12, borderRadius: 14, borderWidth: 1 },
  otpBox: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  otpText: { fontSize: 28, fontWeight: '900', color: '#D4AF7A', fontVariant: ['tabular-nums'], letterSpacing: 6 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 4 },
  trackBtnGradient: { minHeight: 48, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  trackBtnText: { fontSize: 14, fontWeight: '800', color: '#000', letterSpacing: 0.2 },
  pinStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1 },
  primaryBtn: { flexDirection: 'row', gap: 6, marginTop: 12, borderRadius: 14, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  softBtn: { flex: 1, flexDirection: 'row', gap: 5, borderRadius: 14, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  rateRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1, marginBottom: 10 },
  reasonBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, padding: 10, borderRadius: 12, marginBottom: 10 },
  copyChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  helpLink: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, alignSelf: 'flex-start' },
  dangerBtn: { marginTop: 12, minHeight: 46, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tlDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, marginTop: 3 },
  tlLine: { width: 1.5, flex: 1, marginTop: 2 },
});
