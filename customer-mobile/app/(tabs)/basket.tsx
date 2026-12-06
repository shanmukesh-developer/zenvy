import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, TextInput, Alert, RefreshControl, Image } from 'react-native';
import ActivityIndicator from '../../components/ZenLoader'; // ZenWe loader (bowl + steam) in place of the circular spinner
import { KeyboardAvoidingView } from '../../components/KeyboardAvoidingView';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Clipboard from '@react-native-clipboard/clipboard';
import * as Haptics from 'expo-haptics';
import { useRouter, useIsFocused, useLocalSearchParams } from 'expo-router';
import { cbApi } from '../../modules/campusBooking/cbApi';
import { cbCart } from '../../modules/campusBooking/cbCart';
import { Ionicons } from '@expo/vector-icons';
import TabBackButton from '../../components/TabBackButton';
import { COLORS, SHADOWS, BUTTON } from '../../constants/theme';
import { plainDiscountLabel } from '../../utils/billLabel';
import { useTopInset } from '../../utils/useTopInset';
import { useCart, useBasketQuote, useServiceability, isCustomRequest, isBasketKind, storeGroupsOf, BASKET_KINDS, BASKET_LABELS, BasketKind, DELIVERY_INSTRUCTIONS, DELIVERY_INSTRUCTIONS_KEY, type StoreGroup } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { summarizeCustomizations } from '../../components/CustomizeDrawer';
import AmbientBackground from '../../components/AmbientBackground';
import { useDietLight } from '../../components/local/dietLightTheme';
const EMPTY_CART = require('../../assets/home-redesign-2026-11-09/basket-fab-zenwe-veg-basket-2026-11-24.webp'); // owner's basket logo, 24 Nov 2026
import { StaggeredSection, FloatingPulse, BounceIn } from '../../components/AnimatedSection';
import DopaminePressable, { ActionPressable } from '../../components/DopaminePressable';
import SafeImage from '../../components/SafeImage';
import { stallPayCopy } from '../../utils/localVendor';
import { formatINR, formatClock, plural } from '../../utils/format';
import SymbolIcon from '../../components/SymbolIcon';

// Clean chip labels for the stored instruction ids (the ids and notes sent with the order stay the same).
const INSTRUCTION_LABELS: Record<string, string> = {
  no_cutlery: 'No plastic cutlery',
  call_arrival: 'Call when you arrive',
  guard_desk: 'Leave with the hostel guard',
};
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]\uFE0F?/gu;
const stripEmoji = (t: string) => t.replace(EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();

export default function BasketScreen() {
  // Real status-bar inset, never less than the old fixed padding (utils/useTopInset)
  const topPad = useTopInset();
  const basketFocused = useIsFocused();
  const { isDark, colors } = useTheme();
  const { user } = useAuth();
  const { baskets, basketCounts, basketTotals, activeBasket, setActiveBasket, lastAddedBasket, lastAddedAt, cartLoaded, removeFromCart, updateQuantity, clearBasket, removeItems: removeAnyItems, roomCode, isHosting, roomStatus, roomMessage, groupClosesAt, handleHostRoom, handleJoinRoom, handleDisconnect } = useCart();
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [inputCode, setInputCode] = useState('');
  // Same check for the Join button and the keyboard's Go key (autocorrect off: it could change "ZN-4821").
  const joinCodeReady = inputCode.trim().length >= 3;
  // Inline "Copied" on the room code (replaces a blocking alert); resets after 2 s.
  const [codeCopied, setCodeCopied] = useState(false);
  useEffect(() => {
    if (!codeCopied) return;
    const t = setTimeout(() => setCodeCopied(false), 2000);
    return () => clearTimeout(t);
  }, [codeCopied]);
  const submitJoinCode = () => {
    if (!inputCode || inputCode.trim().length < 3) {
      Alert.alert('Check the room code', 'Enter the room code your roommate shared.');
      return;
    }
    handleJoinRoom(inputCode.trim().toUpperCase());
    setIsJoinOpen(false);
  };
  const [selectedInstructions, setSelectedInstructions] = useState<string[]>([]);
  const router = useRouter();
  // Group basket: starting, joining or leaving always lands on a clean card (no half-open join row).
  const resetGroupCard = () => { setIsJoinOpen(false); setInputCode(''); };
  const onHostRoom = () => { resetGroupCard(); handleHostRoom(); };
  // A stray tap on "Leave group" used to drop the student out of the shared basket at once: confirm first.
  const onLeaveGroup = () => {
    Alert.alert(
      'Leave the group basket?',
      'The items in your basket stay on this phone.',
      [
        { text: 'Stay', style: 'cancel' },
        { text: 'Leave group', style: 'destructive', onPress: () => { resetGroupCard(); handleDisconnect(); } },
      ]
    );
  };

  // Four baskets (Restaurants, Groceries, Campus store, Local stores; owner, 6 Nov 2026), each with its own checkout.
  // A basket with one shop looks exactly as a single basket; with several shops each shop gets its own section.
  const basketKind: BasketKind = activeBasket;
  const cart = baskets[basketKind];
  const totalItems = basketCounts[basketKind];
  const totalPrice = basketTotals[basketKind];
  const removeItems = (m: { ids?: string[]; names?: string[] }) => removeAnyItems({ ...m, basket: basketKind });

  // Opens on ?basket=… (deep links, after an order), else on the basket that just got a new item,
  // else on a basket that has items when the selected one is empty. Waits for the saved baskets to
  // load: on a cold start every basket reads 0 until then, which used to leave an empty basket open.
  const { basket: basketParamRaw } = useLocalSearchParams<{ basket?: string | string[] }>();
  const basketParam = Array.isArray(basketParamRaw) ? basketParamRaw[0] : basketParamRaw;
  const seenAddedAtRef = useRef(0);
  const skipAutoPickRef = useRef(false);
  useEffect(() => {
    if (!basketFocused || !cartLoaded) return;
    if (isBasketKind(basketParam)) {
      setActiveBasket(basketParam);
      seenAddedAtRef.current = lastAddedAt;
      skipAutoPickRef.current = true;
      try { router.setParams({ basket: undefined } as any); } catch {}
      return;
    }
    if (skipAutoPickRef.current) {
      skipAutoPickRef.current = false;
      return;
    }
    if (lastAddedBasket && lastAddedAt > seenAddedAtRef.current) {
      setActiveBasket(lastAddedBasket);
    } else if (basketCounts[activeBasket] === 0) {
      const withItems = (lastAddedBasket && basketCounts[lastAddedBasket] > 0) ? lastAddedBasket : BASKET_KINDS.find((k) => basketCounts[k] > 0);
      if (withItems) setActiveBasket(withItems);
    }
    seenAddedAtRef.current = lastAddedAt;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basketFocused, basketParam, cartLoaded]);

  // A basket with several shops (restaurants 5 Nov, Groceries and Local stores 6 Nov 2026): one section per shop, each
  // its own order with its own bill and Checkout button. The one-shop basket looks exactly as before. The Campus store
  // tab always shows one section per campus stall (each is booked for pickup on its own, no delivery or platform fee).
  const isCampus = basketKind === 'campus';
  const storeGroups = storeGroupsOf(cart);
  const multiRestaurant = isCampus || storeGroups.length > 1;
  // The bill comes from the server (POST /api/orders/quote); guests see an item estimate only. With several
  // restaurants each section asks for its own bill instead (a whole-basket quote would be refused).
  const { quote, loading: quoteLoading, error: quoteError, refresh: refreshQuote, hasOrderLines } = useBasketQuote(null, !!user && !multiRestaurant, basketFocused, basketKind);
  const { serviceability } = useServiceability();
  // Campus stalls keep their own hours (shown in each stall's section), not the delivery hours.
  const isClosed = !isCampus && (quote?.serviceability?.open === false || serviceability?.open === false);
  const closedMessage = stripEmoji(String(quote?.serviceability?.message || serviceability?.message ||
    `Campus stores are closed for the night. Ordering opens again at ${serviceability?.reopensAt ? formatClock(serviceability.reopensAt) : '6:00 AM'}.`));
  const customCount = cart.filter((i) => isCustomRequest(i)).length;
  // Send a list: the price is optional, so a list can be "price after shopping" (total 0).
  const customTotal = cart.filter((i) => isCustomRequest(i)).reduce((sum, i) => sum + (Number(i.price) || 0) * (Number(i.quantity) || 0), 0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(DELIVERY_INSTRUCTIONS_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (!cancelled && Array.isArray(parsed)) setSelectedInstructions(parsed.filter((x) => typeof x === 'string'));
        }
      } catch (e) {}
    })();
    return () => { cancelled = true; };
  }, []);

  const toggleInstruction = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedInstructions((prev) => {
      const updated = prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id];
      AsyncStorage.setItem(DELIVERY_INSTRUCTIONS_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  };

  const unavailable: { id?: string; name?: string }[] = quoteError?.code === 'ITEMS_UNAVAILABLE' && Array.isArray(quoteError.body?.unavailableItems)
    ? quoteError.body.unavailableItems
    : quoteError?.code === 'BOOKING_ONLY_ITEMS' && Array.isArray(quoteError.body?.bookingOnlyItems)
      ? quoteError.body.bookingOnlyItems.map((n: any) => ({ name: String(n || '') }))
      : [];
  // CampusBites stall basket: the stall delivers it, cash to the stall
  const stallLine = cart.find((i) => i.isStall && !isCustomRequest(i));
  const isStallBasket = quote ? quote.fulfilment === 'VENDOR' : !!stallLine;
  const stallName = quote?.store?.name || stallLine?.restaurantName || 'the stall';
  // This store / stall is closed (its own hours), told by the quote: a calm notice, not a bill error.
  const storeClosed = quoteError?.code === 'STORE_CLOSED';
  const storeOpensAt = storeClosed && typeof quoteError?.body?.opensAt === 'string' ? formatClock(quoteError.body.opensAt) : '';
  const storeClosedTitle = basketKind === 'stall' ? 'This stall is closed now' : `${stallLine?.restaurantName || cart[0]?.restaurantName || 'This store'} is closed now`;
  const storeClosedText = storeOpensAt ? `Opens at ${storeOpensAt}. Your basket is saved.` : 'Your basket is saved. Check back when it opens.';
  // A weight / flavour pick is missing or no longer offered (OPTION_INVALID): checkout would refuse it too.
  const optionInvalid = quoteError?.code === 'OPTION_INVALID';
  // College rules (backend utils/campuses): a store of another college or a coming-soon college; a retry gives the
  // same answer (a paused college may reopen, so Try again stays for it).
  const collegeRefusal = ['STORE_NOT_AT_CAMPUS', 'CAMPUS_PAUSED', 'CAMPUS_SOON'].includes(String(quoteError?.code || ''));
  const collegeFinal = quoteError?.code === 'STORE_NOT_AT_CAMPUS' || quoteError?.code === 'CAMPUS_SOON';
  // Below the store's minimum order (MIN_ORDER_NOT_MET): not an error, just "add ₹X more" (phone test 6 Dec 2026: it
  // showed "We couldn't calculate your bill" with Try again while checkout stayed on).
  const minOrderShort = quoteError?.code === 'MIN_ORDER_NOT_MET';
  const minOrderValue = minOrderShort ? Number(quoteError?.body?.minOrderValue) || 0 : 0;
  const minOrderGap = minOrderShort ? Math.max(0, minOrderValue - (Number(quoteError?.body?.subtotal) || 0)) : 0;
  const minOrderStore = minOrderShort ? String(quoteError?.body?.storeName || '').trim() : '';
  const optionItemId: string | null = optionInvalid && quoteError?.body?.menuItemId ? String(quoteError.body.menuItemId) : null;
  const chooseAgain = () => {
    if (optionItemId) {
      removeItems({ ids: [optionItemId] });
      router.push(`/products/${optionItemId}` as any);
    }
  };
  // Don't send people to checkout just to be refused there.
  const checkoutBlocked = !!user && (isClosed || storeClosed || unavailable.length > 0 || optionInvalid || minOrderShort);
  const checkoutLabel = !user
    ? `Go to checkout · ${plural(totalItems, 'item')}`
    : isClosed || storeClosed
      ? 'Ordering closed'
      : unavailable.length > 0
        ? 'Remove unavailable items first'
        : optionInvalid
          ? 'Choose the item options first'
          : minOrderShort
            ? (minOrderGap > 0 ? `Add ${formatINR(minOrderGap)} more to order` : 'Below the minimum order')
            : `Go to checkout · ${plural(totalItems, 'item')}`;
  // The server bill's total on the button's right (signed in, bill ready); otherwise only the label.
  const checkoutAmount = user && quote && !checkoutBlocked && hasOrderLines ? formatINR(quote.finalPrice) : '';
  // Other baskets that hold items (the empty state offers a one-tap switch to them).
  const otherFilled = BASKET_KINDS.filter((k) => k !== basketKind && basketCounts[k] > 0);

  // One basket line (also used inside each restaurant's section when the basket has several restaurants).
  const renderItemCard = (item: any, i: number) => {
    const custom = isCustomRequest(item);
    const lastOne = Number(item.quantity) <= 1;
    const optionsText = item.customizations && Object.keys(item.customizations).length > 0 ? summarizeCustomizations(item.customizations) : '';
    // The marked original price, struck through as on the dish page (plain lines only: options change the price).
    const wasEach = !optionsText && Number(item.originalPrice) > Number(item.price) && Number(item.price) > 0 ? Number(item.originalPrice) : 0;
    return (
              <StaggeredSection key={item.cartKey || item.id || i} delay={Math.min(i + 1, 6) * 70} direction="up">
                <View style={[s.itemCard, { backgroundColor: cardBg, borderColor: d.edge }]}>
                  {item.image ? (
                    <SafeImage source={{ uri: item.image }} style={[s.itemImg, { backgroundColor: d.soft }]} />
                  ) : (
                    <View style={[s.itemImg, { backgroundColor: d.soft, alignItems: 'center', justifyContent: 'center' }]}>
                      <Ionicons name={custom ? 'list-outline' : SECTION_ICON[basketKind]} size={22} color={d.acc} />
                    </View>
                  )}
                  <View style={s.itemInfo}>
                    <Text style={[s.itemName, { color: txt }]} numberOfLines={2}>{item.name}</Text>
                    {!!item.restaurantName && !multiRestaurant && (
                      <Text style={{ fontSize: 12, color: txtSec, marginTop: 1 }} numberOfLines={1}>from {item.restaurantName}</Text>
                    )}
                    {!!optionsText && (
                      <Text style={{ fontSize: 12, color: goldColor, marginTop: 3, fontWeight: '600', lineHeight: 16 }} numberOfLines={2}>
                        {optionsText}
                      </Text>
                    )}
                    {!!item.addedBy && !!roomCode && (
                      <View style={[s.addedByPill, { backgroundColor: d.soft }]}>
                        <Ionicons name="person-outline" size={11} color={d.acc} />
                        <Text style={{ fontSize: 11, fontWeight: '800', color: d.acc }} numberOfLines={1}>Added by {item.addedBy}</Text>
                      </View>
                    )}
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6, marginTop: 6 }}>
                      {custom && !(Number(item.price) > 0) ? (
                        <View style={[s.afterShopPill, { backgroundColor: d.mute }]}>
                          <Text style={{ fontSize: 12, fontWeight: '800', color: d.muteInk }}>Price after shopping</Text>
                        </View>
                      ) : (
                        <>
                          <Text style={[s.itemPrice, { color: txt }]}>{formatINR(Number(item.price) * Number(item.quantity))}</Text>
                          {wasEach > 0 && (
                            <Text style={[s.itemEach, { color: txtSec, textDecorationLine: 'line-through' }]}>{formatINR(wasEach * Number(item.quantity))}</Text>
                          )}
                          {item.quantity > 1 && (
                            <Text style={[s.itemEach, { color: txtSec }]}>{formatINR(item.price)} each</Text>
                          )}
                          {custom && (
                            <Text style={[s.itemEach, { color: txtSec }]}>estimate</Text>
                          )}
                        </>
                      )}
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end', justifyContent: lastOne ? 'flex-end' : 'space-between', alignSelf: 'stretch', gap: 10 }}>
                    {/* One bin per line (phone test 6 Dec 2026: two at quantity 1, where the stepper's minus is the bin). */}
                    {!lastOne && (
                    <TouchableOpacity
                      style={[s.removeBtn, { backgroundColor: isDark ? 'rgba(239,68,68,0.15)' : 'rgba(239,68,68,0.08)' }]}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      onPress={() =>
                        Alert.alert('Remove item?', `Remove "${item.name}" from your basket?`, [
                          { text: 'Keep it', style: 'cancel' },
                          { text: 'Remove', style: 'destructive', onPress: () => removeFromCart(item.cartKey || item.id) }
                        ])
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${item.name}`}
                    >
                      <Ionicons name="trash-outline" size={15} color="#EF4444" />
                    </TouchableOpacity>
                    )}
                    <View style={[s.qtyWrap, { backgroundColor: d.soft, borderColor: d.line }]}>
                      <DopaminePressable
                        style={[s.qtyBtn, { backgroundColor: d.card }]}
                        onPress={() => updateQuantity(item.cartKey || item.id, Math.max(0, item.quantity - 1))}
                        accessibilityRole="button"
                        accessibilityLabel={lastOne ? `Remove ${item.name}` : `Decrease quantity of ${item.name}, now ${item.quantity}`}
                        sound="click"
                        activeScale={0.88}
                      >
                        {/* At one, minus removes the line: say so with the bin. */}
                        {lastOne
                          ? <Ionicons name="trash-outline" size={14} color={d.acc} />
                          : <SymbolIcon name="remove" style={[s.qtyText, { color: d.acc }]} />}
                      </DopaminePressable>
                      <Text style={[s.qtyNum, { color: txt }]} accessibilityLabel={`Quantity ${item.quantity}`}>{item.quantity}</Text>
                      <DopaminePressable
                        style={[s.qtyBtn, { backgroundColor: d.acc }]}
                        onPress={() => updateQuantity(item.cartKey || item.id, item.quantity + 1)}
                        accessibilityRole="button"
                        accessibilityLabel={`Increase quantity of ${item.name}, now ${item.quantity}`}
                        sound="click"
                        activeScale={0.88}
                      >
                        <SymbolIcon name="add" style={[s.qtyText, { color: d.onAcc }]} />
                      </DopaminePressable>
                    </View>
                  </View>
                </View>
              </StaggeredSection>
    );
  };

  const d = useDietLight();
  const bg = d.page;
  const cardBg = colors.card;
  const txt = colors.text;
  const txtSec = colors.textSecondary;
  const border = colors.border;
  // Owner, 10 Nov 2026: one look - the diet accent (red Non-veg / green Veg) instead of the old red / gold split.
  const goldColor = d.acc;
  const actionBtnBg = d.acc;

  // The checkout button floats over the page. The list stops above it (its measured height plus its
  // offset), so no card can ever sit under it, at rest or scrolled to the end.
  const [checkoutH, setCheckoutH] = useState(CHECKOUT_EST_HEIGHT);
  const showFloatingCheckout = totalItems > 0 && !multiRestaurant;
  const listBottom = showFloatingCheckout ? CHECKOUT_BOTTOM + checkoutH + 12 : 0;
  // Checkout for the basket, or for one shop's order (?store=) when the basket has several shops. A campus stall
  // opens its booking checkout (modules/campusBooking/CbCartScreen: the campus booking API, pay the stall by UPI).
  const goToCheckout = (storeId?: string) => {
    if (!user) {
      Alert.alert(
        'Sign in to check out',
        isCampus ? 'Sign in to book from campus stalls and track your pickup.' : 'Sign in to place your order and track it.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Sign in', onPress: () => router.push('/login' as any) }
        ]
      );
      return;
    }
    if (isCampus) {
      if (storeId) router.push(`/campus-booking/cart/${encodeURIComponent(storeId)}` as any);
      return;
    }
    router.push(`/checkout?basket=${basketKind}${storeId ? `&store=${encodeURIComponent(storeId)}` : ''}` as any);
  };

  return (
    <KeyboardAvoidingView style={[s.container, { paddingTop: 0, backgroundColor: bg }]} enabled={basketFocused}>
      <View style={{ flex: 1, marginBottom: listBottom }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={user && hasOrderLines ? <RefreshControl refreshing={!!quoteLoading} onRefresh={refreshQuote} tintColor={goldColor} colors={[d.acc]} /> : undefined}
      >
        <View style={{ backgroundColor: d.top, paddingTop: topPad + 8, paddingBottom: 14, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }}>
            <TabBackButton />
            <View style={{ flexShrink: 1 }}>
              <Text style={[s.pageTitle, { color: d.dk, marginBottom: 0, paddingHorizontal: 0, textAlign: 'left' }]} accessibilityRole="header" numberOfLines={1}>Your basket</Text>
              <Text style={[s.pageSub, { color: d.dk }]} numberOfLines={1}>
                {totalItems > 0
                  ? `${plural(totalItems, 'item')} in ${BASKET_LABELS[basketKind]}${storeGroups.length > 1 ? ` · ${storeGroups.length} ${isCampus ? 'stalls' : 'shops'}` : ''}`
                  : `${BASKET_LABELS[basketKind]} basket`}
              </Text>
            </View>
          </View>
          {cart.length > 0 && (
            <TouchableOpacity
              style={[s.clearBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.75)', borderColor: d.line }]}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={`Clear your ${BASKET_LABELS[basketKind]} basket`}
              accessibilityHint="Asks before removing anything. Your other baskets stay as they are."
              onPress= {() => {
                Alert.alert(
                  `Clear your ${BASKET_LABELS[basketKind]} basket?`,
                  `This removes the ${plural(totalItems, 'item')} in your ${BASKET_LABELS[basketKind]} basket. Your other baskets stay as they are.`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Clear this basket',
                      style: 'destructive',
                      onPress: () => clearBasket(basketKind),
                    }
                  ]
                );
              }}
            >
              <Ionicons name="trash-outline" size={13} color={d.acc} />
              <Text style={{ fontSize: 12, fontWeight: '800', color: d.acc, letterSpacing: 0.1 }}>Clear</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Basket switch: Restaurants · Groceries · Campus store · Local stores (label over count, so four fit at large text) */}
        <View style={[s.segWrap, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.65)', borderColor: d.line, marginBottom: 0 }]} accessibilityRole="tablist">
          {BASKET_KINDS.map((k) => {
            const selected = k === basketKind;
            const n = basketCounts[k];
            return (
              <TouchableOpacity
                key={k}
                style={[s.seg, selected && ({ backgroundColor: d.card, borderColor: d.edge, shadowColor: d.acc, shadowOpacity: isDark ? 0 : 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 })]}
                onPress={() => { if (!selected) { Haptics.selectionAsync().catch(() => {}); setActiveBasket(k); } }}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={`${BASKET_LABELS[k]} basket, ${plural(n, 'item')}`}
              >
                <Text style={[s.segText, { color: selected ? d.acc : d.dk, opacity: selected || n > 0 ? 1 : 0.62 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{BASKET_LABELS[k]}</Text>
                <View style={[s.segBadge, { backgroundColor: selected ? d.acc : n > 0 ? d.soft : 'transparent', borderColor: selected || n > 0 ? 'transparent' : d.line }]}>
                  <Text style={[s.segCount, { color: selected ? d.onAcc : n > 0 ? d.acc : txtSec }]} numberOfLines={1}>{n}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
        </View>

        {/* Group basket (restaurant orders only) */}
        {basketKind === 'restaurant' && (
        <StaggeredSection delay={50} direction="up">
          <View style={[s.groupCard, { backgroundColor: cardBg, borderColor: d.edge }]}>
            {!roomCode ? (
              <View>
                {/* Owner, 10 Nov 2026: one quiet row - icon, "Order together", Start (accent) / Join (soft) */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={[s.iconWell42, { backgroundColor: d.soft, borderColor: d.line }]} accessibilityElementsHidden importantForAccessibility="no">
                      <Ionicons name="people-outline" size={21} color={d.acc} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: txt }} accessibilityRole="header">Order together</Text>
                      <Text style={{ fontSize: 12, color: txtSec, marginTop: 2, lineHeight: 16 }}>One basket with your roommates. One person checks out and pays.</Text>
                    </View>
                    <View style={{ gap: 6 }}>
                      <TouchableOpacity onPress={onHostRoom} activeOpacity={0.8} style={[s.groupMiniBtn, { backgroundColor: d.acc }]} accessibilityRole="button" accessibilityLabel="Start a group basket">
                        <Text style={{ color: d.onAcc, fontSize: 12, fontWeight: '800' }}>Start</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => { setIsJoinOpen(!isJoinOpen); if (isJoinOpen) setInputCode(''); }} activeOpacity={0.8} style={[s.groupMiniBtn, { backgroundColor: d.soft }]} accessibilityRole="button" accessibilityLabel={isJoinOpen ? 'Close the join box' : 'Join a group basket'} accessibilityState={{ expanded: isJoinOpen }}>
                        <Text style={{ color: d.acc, fontSize: 12, fontWeight: '800' }}>{isJoinOpen ? 'Close' : 'Join'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                {isJoinOpen && (
                  <View style={s.joinInputRow}>
                    <TextInput
                      style={[s.joinInput, { color: txt, borderColor: joinCodeReady ? d.acc : border, backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : d.soft }]}
                      placeholder="Room code, e.g. ZN-4821"
                      placeholderTextColor={txtSec}
                      value={inputCode}
                      onChangeText={(t) => setInputCode(t.toUpperCase())}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      autoFocus
                      maxLength={16}
                      returnKeyType="go"
                      onSubmitEditing={submitJoinCode}
                      accessibilityLabel="Room code"
                    />
                    <TouchableOpacity
                      style={[s.joinSubmit, { backgroundColor: d.acc, opacity: joinCodeReady ? 1 : 0.5 }]}
                      onPress={submitJoinCode}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel="Join room"
                      accessibilityState={{ disabled: !joinCodeReady }}
                    >
                      <Text style={[s.joinSubmitText, { color: d.onAcc }]}>Join</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ) : (
              <View style={s.activeRoomCard}>
                <View style={[s.roomStatusRow, { marginBottom: 6 }]}>
                  {roomStatus === 'connecting' ? (
                    <ActivityIndicator size="small" color={goldColor} />
                  ) : (
                    <View style={[s.liveRing, { borderColor: roomStatus === 'live' ? 'rgba(16,185,129,0.35)' : roomStatus === 'error' ? 'rgba(239,68,68,0.35)' : 'rgba(245,158,11,0.35)' }]}>
                      <View style={[s.liveDot, roomStatus !== 'live' && { backgroundColor: roomStatus === 'error' ? '#EF4444' : '#F59E0B' }]} />
                    </View>
                  )}
                  <Text style={{ flex: 1, fontSize: 12, fontWeight: '900', color: roomStatus === 'live' ? (isDark ? '#34D399' : '#047857') : roomStatus === 'error' ? '#EF4444' : txtSec, letterSpacing: 0.2 }} numberOfLines={1} accessibilityLiveRegion="polite">
                    {roomStatus === 'live'
                      ? `Group basket live (${isHosting ? "you're the host" : 'joined'})`
                      : roomStatus === 'connecting'
                        ? 'Connecting…'
                        : roomStatus === 'waiting'
                          ? 'Waiting for the host'
                          : roomStatus === 'error'
                            ? 'Connection problem'
                            : `Group basket (${isHosting ? "you're the host" : 'joined'})`}
                  </Text>
                </View>
                {/* Always the same height (idle message or none), so the card never jumps between states. */}
                <Text style={s.roomMessage} numberOfLines={2}>
                  <Text style={{ color: txtSec }}>{roomMessage || ''}</Text>
                </Text>
                <View style={s.roomCodeRow}>
                  <View style={{ flexShrink: 1 }}>
                    <Text style={{ fontSize: 12, color: txtSec, fontWeight: '700', letterSpacing: 0.2, marginBottom: 2 }}>Room code · share it with your roommates</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={s.roomCodeText} selectable>
                        <Text style={{ color: goldColor }}>{roomCode}</Text>
                      </Text>
                      <TouchableOpacity
                        style={[s.copyBtn, { backgroundColor: codeCopied ? d.acc : d.soft }]}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityLabel={codeCopied ? 'Room code copied' : `Copy room code ${roomCode}`}
                        onPress={() => {
                          Clipboard.setString(roomCode);
                          Haptics.selectionAsync().catch(() => {});
                          setCodeCopied(true);
                        }}
                      >
                        <Ionicons name={codeCopied ? 'checkmark' : 'copy-outline'} size={12} color={codeCopied ? d.onAcc : d.acc} />
                        <Text style={{ fontSize: 12, fontWeight: '800', color: codeCopied ? d.onAcc : d.acc }}>{codeCopied ? 'Copied' : 'Copy'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <TouchableOpacity style={s.disconnectBtn} onPress={onLeaveGroup} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Leave the group basket">
                    <Text style={s.disconnectText} numberOfLines={1}>Leave group</Text>
                  </TouchableOpacity>
                </View>
                {isHosting && groupClosesAt ? <GroupCloseCountdown until={groupClosesAt} color={txtSec} accent={d.acc} /> : null}
              </View>
            )}
          </View>
        </StaggeredSection>
        )}

        {cart.length === 0 ? (
          <StaggeredSection delay={100} direction="up">
            <View style={[s.emptyBox, { backgroundColor: cardBg, borderColor: d.edge }]}>
              {/* Owner, 10 Nov 2026: a real cart full of items on a soft diet-colour circle */}
              <View style={{ width: 128, height: 128, borderRadius: 64, backgroundColor: d.soft, borderWidth: 1, borderColor: d.line, marginBottom: 18, alignItems: 'center', justifyContent: 'flex-end' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Image source={EMPTY_CART} style={{ width: 118, height: 134, marginBottom: 4 }} resizeMode="contain" accessibilityIgnoresInvertColors />
              </View>
              <Text style={[s.emptyTitle, { color: txt }]} accessibilityRole="header">Your {BASKET_LABELS[basketKind]} basket is empty</Text>
              <Text style={[s.emptyDesc, { color: txtSec }]}>
                {basketKind === 'store'
                  ? 'Add groceries, snacks and room essentials from the Groceries shops.'
                  : basketKind === 'campus'
                    ? 'Add food and essentials from campus stalls. You pick them up at the stall counter.'
                    : basketKind === 'stall'
                      ? 'Add snacks and meals from local stores near campus. You pay the store in cash.'
                      : 'Add meals from restaurants. Groceries, campus stalls and local stores have their own baskets.'}
              </Text>
              {(() => {
                const browseLabel = basketKind === 'store' ? 'Browse groceries' : basketKind === 'campus' ? 'Browse campus stalls' : basketKind === 'stall' ? 'Browse local stores' : 'Browse restaurants';
                return (
                  <TouchableOpacity
                    style={[s.exploreBtn, { backgroundColor: d.acc, shadowColor: d.acc }]}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={browseLabel}
                    onPress={() => router.push((basketKind === 'store' ? '/(tabs)/others' : basketKind === 'campus' ? '/campus-booking' : basketKind === 'stall' ? '/(tabs)/local' : '/(tabs)') as any)}
                  >
                    <Text style={[s.exploreBtnText, { color: d.onAcc }]}>{browseLabel}</Text>
                    <Ionicons name="arrow-forward" size={15} color={d.onAcc} />
                  </TouchableOpacity>
                );
              })()}
              {/* Other baskets that already hold items: one tap switches to them (counts are the real basket counts). */}
              {otherFilled.length > 0 && (
                <View style={[s.otherBaskets, { borderTopColor: d.line }]}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: txtSec, marginBottom: 8, textAlign: 'center' }}>Waiting in your other baskets</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
                    {otherFilled.map((k) => (
                      <TouchableOpacity
                        key={k}
                        onPress={() => { Haptics.selectionAsync().catch(() => {}); setActiveBasket(k); }}
                        activeOpacity={0.8}
                        style={[s.otherChip, { backgroundColor: d.soft, borderColor: d.line }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Open your ${BASKET_LABELS[k]} basket, ${plural(basketCounts[k], 'item')}`}
                      >
                        <Ionicons name={SECTION_ICON[k]} size={14} color={d.acc} />
                        <Text style={{ fontSize: 12, fontWeight: '800', color: d.acc }}>{BASKET_LABELS[k]} · {basketCounts[k]}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
            </View>
          </StaggeredSection>
        ) : (
          <>
            {isClosed && (
              <StaggeredSection delay={60} direction="up">
                <View style={[s.multiRestBanner, { backgroundColor: d.soft, borderColor: d.line }]} accessibilityRole="alert">
                  <View style={[s.bannerIcon, { backgroundColor: d.card }]}><Ionicons name="moon-outline" size={15} color={d.acc} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.multiRestTitle, { color: txt }]}>Ordering is closed</Text>
                    <Text style={[s.multiRestSub, { color: txtSec }]}>{closedMessage} Your basket is saved.</Text>
                  </View>
                </View>
              </StaggeredSection>
            )}

            {!isClosed && storeClosed && (
              <StaggeredSection delay={60} direction="up">
                <View style={[s.multiRestBanner, { backgroundColor: d.soft, borderColor: d.line }]} accessibilityRole="alert">
                  <View style={[s.bannerIcon, { backgroundColor: d.card }]}><Ionicons name="time-outline" size={15} color={d.acc} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.multiRestTitle, { color: txt }]}>{storeClosedTitle}</Text>
                    <Text style={[s.multiRestSub, { color: txtSec }]}>{storeClosedText}</Text>
                  </View>
                </View>
              </StaggeredSection>
            )}

            {unavailable.length > 0 && (
              <StaggeredSection delay={70} direction="up">
                <View style={[s.multiRestBanner, { backgroundColor: isDark ? 'rgba(239,68,68,0.1)' : 'rgba(239,68,68,0.06)', borderColor: 'rgba(239,68,68,0.3)' }]} accessibilityRole="alert">
                  <View style={[s.bannerIcon, { backgroundColor: isDark ? 'rgba(239,68,68,0.18)' : '#FFFFFF' }]}><Ionicons name="alert-circle-outline" size={15} color="#EF4444" /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.multiRestTitle, { color: isDark ? '#F87171' : '#B91C1C' }]}>{unavailable.length === 1 ? 'One item is unavailable' : 'Some items are unavailable'}</Text>
                    <Text style={[s.multiRestSub, { color: txtSec }]} numberOfLines={3}>{unavailable.map((u) => u.name).filter(Boolean).join(', ') || quoteError?.message}</Text>
                  </View>
                  <TouchableOpacity
                    style={s.bannerBtn}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${plural(unavailable.length, 'unavailable item')} from your basket`}
                    onPress={() => removeItems({
                      ids: unavailable.map((u) => String(u.id || '')).filter(Boolean),
                      names: unavailable.map((u) => String(u.name || '')).filter(Boolean),
                    })}
                  >
                    <Text style={s.bannerBtnText}>Remove</Text>
                  </TouchableOpacity>
                </View>
              </StaggeredSection>
            )}
            {!multiRestaurant && cart.map((item: any, i: number) => renderItemCard(item, i))}
            {!multiRestaurant && storeGroups[0] ? (
              <AddMoreFromStore storeId={storeGroups[0].storeId} name={storeGroups[0].storeName || 'this store'} campus={isCampus} />
            ) : null}

            {multiRestaurant && isCampus && storeGroups.map((g, gi) => (
              <CampusStallSection
                key={g.storeId || `stall-${gi}`}
                group={g}
                index={gi}
                count={storeGroups.length}
                signedIn={!!user}
                active={basketFocused}
                renderItemCard={renderItemCard}
                onCheckout={() => goToCheckout(g.storeId)}
              />
            ))}

            {multiRestaurant && !isCampus && storeGroups.map((g, gi) => (
              <RestaurantOrderSection
                key={g.storeId || `group-${gi}`}
                basket={basketKind}
                group={g}
                index={gi}
                count={storeGroups.length}
                signedIn={!!user}
                active={basketFocused}
                orderingClosed={isClosed}
                renderItemCard={renderItemCard}
                onRemoveItems={removeItems}
                onCheckout={() => goToCheckout(g.storeId)}
              />
            ))}

            {!multiRestaurant && (
            <StaggeredSection delay={(cart.length + 1) * 80} direction="up">
              <View style={[s.billCard, { backgroundColor: cardBg, borderColor: d.edge, borderWidth: 1 }]}>
                <View style={s.cardHead}>
                  <View style={[s.accentBar, { backgroundColor: d.acc }]} />
                  <Text style={[s.cardHeadText, { color: txt }]} accessibilityRole="header">Bill summary</Text>
                  {user && hasOrderLines && quote && quoteLoading ? (
                    <Text style={{ fontSize: 11, fontWeight: '700', color: txtSec }}>Updating…</Text>
                  ) : null}
                </View>
                {!user ? (
                  <>
                    <View style={s.billRow}>
                      <Text style={[s.billLabel, { color: txtSec }]}>Item total</Text>
                      <Text style={[s.billVal, { color: txt }]}>{formatINR(totalPrice)}</Text>
                    </View>
                    <Text style={[s.billNote, { color: txtSec }]}>Sign in to see the delivery fee, your coupons and the final bill.</Text>
                    <TouchableOpacity onPress={() => router.push('/login' as any)} activeOpacity={0.8} style={[s.softBtn, { backgroundColor: d.soft, borderColor: d.line }]} accessibilityRole="button" accessibilityLabel="Sign in to see your bill">
                      <Ionicons name="log-in-outline" size={15} color={d.acc} />
                      <Text style={[s.softBtnText, { color: d.acc }]}>Sign in</Text>
                    </TouchableOpacity>
                  </>
                ) : !hasOrderLines ? (
                  <>
                    <View style={s.billRow}>
                      <Text style={[s.billLabel, { color: txtSec }]}>Shopping list (estimate)</Text>
                      <Text style={[s.billVal, { color: customTotal > 0 ? txt : txtSec }]}>{customTotal > 0 ? formatINR(customTotal) : 'After shopping'}</Text>
                    </View>
                    <Text style={[s.billNote, { color: txtSec }]}>A rider shops your list. You pay the actual shop bill plus fees in cash on delivery.</Text>
                  </>
                ) : quote ? (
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
                        <Text style={[s.billVal, { color: SAVE_GREEN(isDark) }]}>{formatINR(-Math.abs(Number(disc.amount)))}</Text>
                      </View>
                    ))}
                    <View style={[s.billRow, s.totalRow, { borderTopColor: d.line }]}>
                      <Text style={[s.billLabel, { color: txt, fontSize: 14, fontWeight: '900' }]}>To pay</Text>
                      <Text style={[s.totalVal, { color: goldColor }]}>{formatINR(quote.finalPrice)}</Text>
                    </View>
                    {Number(quote.totalDiscount) > 0 && (
                      <View style={[s.savePill, { backgroundColor: isDark ? 'rgba(52,211,153,0.12)' : '#ECFDF5' }]}>
                        <Ionicons name="pricetag" size={12} color={SAVE_GREEN(isDark)} />
                        <Text style={{ fontSize: 12, fontWeight: '800', color: SAVE_GREEN(isDark) }}>You save {formatINR(quote.totalDiscount)} on this order</Text>
                      </View>
                    )}
                    {isStallBasket ? (
                      <Text style={[s.billNote, { color: txtSec }]}>{stallPayCopy(stallName)}. {stallName} delivers this order itself.</Text>
                    ) : (
                      <View style={s.noteRow}>
                        <Ionicons name="location-outline" size={13} color={txtSec} />
                        <Text style={[s.billNote, { color: txtSec, flex: 1, marginTop: 0 }]}>The rider calls you when they reach your gate.</Text>
                      </View>
                    )}
                    {customCount > 0 && (
                      <Text style={[s.billNote, { color: txtSec }]}>Plus your shopping list, paid in cash on delivery.</Text>
                    )}
                  </View>
                ) : quoteLoading ? (
                  // Skeleton until this basket's own bill arrives (never the other basket's bill).
                  <View accessible accessibilityLabel="Calculating your bill">
                    {[0.42, 0.34, 0.5].map((w, idx) => (
                      <View style={s.billRow} key={idx}>
                        <View style={[s.skelBar, { width: `${w * 100}%` as any, backgroundColor: d.track }]} />
                        <View style={[s.skelBar, { width: 56, backgroundColor: d.track }]} />
                      </View>
                    ))}
                    <View style={[s.billRow, s.totalRow, { borderTopColor: d.line, marginBottom: 0 }]}>
                      <View style={[s.skelBar, { width: 60, backgroundColor: d.track }]} />
                      <View style={[s.skelBar, { width: 80, height: 18, backgroundColor: d.track }]} />
                    </View>
                  </View>
                ) : storeClosed ? (
                  <>
                    <View style={s.billRow}>
                      <Text style={[s.billLabel, { color: txtSec }]}>Item total</Text>
                      <Text style={[s.billVal, { color: txt }]}>{formatINR(totalPrice)}</Text>
                    </View>
                    <Text style={[s.billNote, { color: txtSec }]}>Your full bill shows here once {basketKind === 'stall' ? 'the stall' : 'the store'} opens.</Text>
                  </>
                ) : minOrderShort ? (
                  <>
                    <View style={s.billRow}>
                      <Text style={[s.billLabel, { color: txtSec }]}>Item total</Text>
                      <Text style={[s.billVal, { color: txt }]}>{formatINR(totalPrice)}</Text>
                    </View>
                    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8, padding: 12, borderRadius: 12, backgroundColor: d.soft, borderWidth: 1, borderColor: d.line }}>
                      <Ionicons name="bag-add-outline" size={17} color={d.acc} style={{ marginTop: 1 }} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13.5, fontWeight: '800', color: txt }}>
                          {minOrderGap > 0 ? `Add ${formatINR(minOrderGap)} more to order${minOrderStore ? ` from ${minOrderStore}` : ''}` : 'Below the minimum order'}
                        </Text>
                        {minOrderValue > 0 ? (
                          <Text style={{ fontSize: 12.5, color: txtSec, fontWeight: '600', lineHeight: 17, marginTop: 2 }}>
                            {minOrderStore ? `${minOrderStore} takes orders of ${formatINR(minOrderValue)} or more.` : `Minimum order ${formatINR(minOrderValue)}.`}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  </>
                ) : quoteError ? (
                  <View accessibilityRole="alert">
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <Ionicons name={collegeRefusal ? 'school-outline' : 'cloud-offline-outline'} size={15} color={txtSec} />
                      <Text style={{ fontSize: 13, fontWeight: '800', color: txt, flex: 1 }}>{collegeRefusal ? 'Not available at your college' : "We couldn't calculate your bill"}</Text>
                    </View>
                    <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600', lineHeight: 17, marginBottom: 10 }}>{quoteError.message}</Text>
                    {optionInvalid && optionItemId ? (
                      <TouchableOpacity style={[s.softBtn, { backgroundColor: d.acc, borderColor: d.acc, marginTop: 0 }]} onPress={chooseAgain} activeOpacity={0.8} accessibilityRole="button">
                        <Text style={[s.softBtnText, { color: d.onAcc }]}>Choose again</Text>
                      </TouchableOpacity>
                    ) : unavailable.length === 0 && !collegeFinal && (
                      <TouchableOpacity style={[s.softBtn, { backgroundColor: d.soft, borderColor: d.line, marginTop: 0 }]} onPress={refreshQuote} activeOpacity={0.8} accessibilityRole="button">
                        <Ionicons name="refresh" size={14} color={d.acc} />
                        <Text style={[s.softBtnText, { color: d.acc }]}>Try again</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : null}
              </View>
            </StaggeredSection>
            )}

            {/* Delivery instructions (not for campus stall pickups) */}
            {!isCampus && (
            <StaggeredSection delay={(cart.length + 2) * 80} direction="up">
              <View style={[s.instructionsCard, { backgroundColor: cardBg, borderColor: d.edge, borderWidth: 1 }]}>
                <View style={s.cardHead}>
                  <View style={[s.accentBar, { backgroundColor: d.acc }]} />
                  <Text style={[s.cardHeadText, { color: txt }]} accessibilityRole="header">Delivery instructions</Text>
                  {selectedInstructions.filter((id) => DELIVERY_INSTRUCTIONS.some((p) => p.id === id)).length > 0 && (
                    <Text style={{ fontSize: 11, fontWeight: '800', color: d.acc }}>
                      {selectedInstructions.filter((id) => DELIVERY_INSTRUCTIONS.some((p) => p.id === id)).length} picked
                    </Text>
                  )}
                </View>
                <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600', marginBottom: 10, lineHeight: 16 }}>
                  {isStallBasket ? `Sent to ${stallName} with the delivery address.` : 'Sent to your rider with the delivery address. Saved for your next order.'}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {DELIVERY_INSTRUCTIONS.map(pref => {
                    const isSelected = selectedInstructions.includes(pref.id);
                    const label = INSTRUCTION_LABELS[pref.id] || stripEmoji(pref.label);
                    return (
                      <TouchableOpacity
                        key={pref.id}
                        style={[
                          s.instructionChip,
                          {
                            backgroundColor: isSelected ? d.acc : d.soft,
                            borderColor: isSelected ? d.acc : d.line,
                          }
                        ]}
                        onPress={() => toggleInstruction(pref.id)}
                        activeOpacity={0.8}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: isSelected }}
                        accessibilityLabel={label}
                      >
                        {isSelected && <Ionicons name="checkmark" size={13} color={d.onAcc} />}
                        <Text style={{ fontSize: 12, fontWeight: '800', color: isSelected ? d.onAcc : d.acc }}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </StaggeredSection>
            )}
          </>
        )}

        {/* Breathing room under the last card (the list already ends above the checkout button). */}
        <View style={{ height: totalItems > 0 && !multiRestaurant ? 8 : 120 }} />
      </ScrollView>
      </View>

      {showFloatingCheckout && (
        <FloatingPulse color={d.acc} style={s.checkoutBtnContainer} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== checkoutH) setCheckoutH(h); }}>
          <ActionPressable
            style={[s.checkoutBtn, { backgroundColor: actionBtnBg, width: '100%' }, checkoutBlocked && { opacity: 0.55 }]}
            disabled={checkoutBlocked}
            accessibilityRole="button"
            accessibilityLabel={checkoutAmount ? `${checkoutLabel}, to pay ${checkoutAmount}` : checkoutLabel}
            accessibilityState={{ disabled: checkoutBlocked }}
            onPress={() => goToCheckout()}
            sound="click"
          >
            <View style={s.checkoutInner}>
              <Ionicons name={checkoutBlocked ? 'lock-closed' : 'bag-check-outline'} size={17} color={d.onAcc} />
              <Text style={[s.checkoutText, { color: d.onAcc, flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{checkoutLabel}</Text>
              {!!checkoutAmount && (
                <View style={[s.checkoutAmt, { backgroundColor: isDark && !d.veg ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.2)' }]}>
                  <Text style={[s.checkoutAmtText, { color: d.onAcc }]}>{checkoutAmount}</Text>
                </View>
              )}
            </View>
          </ActionPressable>
        </FloatingPulse>
      )}
    </KeyboardAvoidingView>
  );
}

/**
 * One shop inside a basket that holds several (restaurants 5 Nov, Groceries and Local stores 6 Nov 2026): its items,
 * its own server bill and its own Checkout button. Each shop is placed as a separate order with its own order number
 * and its own fees (restaurant / grocery: delivery + platform fee; local store: as the server prices it). The amounts
 * come from the server quote, never from the app.
 */
/** Host's group with nobody in it yet: "Closes in 12:40 if nobody joins" (CartContext closes it at 0). */
function GroupCloseCountdown({ until, color, accent }: { until: number; color: string; accent: string }) {
  const [now, setNow] = React.useState(Date.now());
  React.useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.round((until - now) / 1000));
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }} accessibilityLiveRegion="none" accessible accessibilityLabel={`Group closes in ${mm} minutes ${Number(ss)} seconds if nobody joins`}>
      <Ionicons name="time-outline" size={14} color={accent} />
      <Text style={{ fontSize: 12.5, fontWeight: '700', color }}>
        Closes in <Text style={{ color: accent, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{mm}:{ss}</Text> if nobody joins
      </Text>
    </View>
  );
}

/**
 * "Add more items" under a shop's items, before its bill (owner, 10 Nov 2026): opens that shop's own page so the
 * student can keep adding from the same place. Campus stalls open their stall page; every other shop its store page.
 */
function AddMoreFromStore({ storeId, name, campus }: { storeId?: string | null; name: string; campus?: boolean }) {
  const router = useRouter();
  const d = useDietLight();
  if (!storeId) return null;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => router.push((campus ? `/campus-booking/stall/${storeId}` : `/restaurant/${storeId}`) as any)}
      accessibilityRole="button"
      accessibilityLabel={`Add more items from ${name}`}
      hitSlop={{ top: 4, bottom: 4 }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 10, minHeight: 46, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 16, backgroundColor: d.soft, borderWidth: 1, borderStyle: 'dashed', borderColor: d.acc }}
    >
      <Ionicons name="add-circle" size={18} color={d.acc} />
      <Text style={{ flex: 1, fontSize: 13, fontWeight: '800', color: d.acc }} numberOfLines={1}>Add more from {name}</Text>
      <Ionicons name="chevron-forward" size={16} color={d.acc} />
    </TouchableOpacity>
  );
}

/** Savings / free green, a deeper step on light cards so it passes contrast (#10B981 on white did not). */
const SAVE_GREEN = (dark: boolean) => (dark ? '#34D399' : '#047857');

/**
 * Head of one shop's section in a multi-shop basket: icon well, the shop's name, its item count and
 * "Order 1 of 2" so it is clear each shop is checked out and delivered on its own.
 */
function SectionHead({ icon, name, items, index, count, kind }: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  name: string;
  items: number;
  index: number;
  count: number;
  kind: 'order' | 'booking';
}) {
  const dl = useDietLight();
  const { colors } = useTheme();
  return (
    <View style={[s.sectionHead, { marginTop: index === 0 ? 0 : 14 }]} accessibilityRole="header" accessible accessibilityLabel={`${name}, ${plural(items, 'item')}${count > 1 ? `, ${kind} ${index + 1} of ${count}` : ''}`}>
      <View style={[s.sectionIcon, { backgroundColor: dl.soft, borderColor: dl.line }]}>
        <Ionicons name={icon} size={16} color={dl.acc} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 15, fontWeight: '900', color: colors.text, letterSpacing: -0.1 }} numberOfLines={1}>{name}</Text>
        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginTop: 1 }} numberOfLines={1}>
          {plural(items, 'item')}{count > 1 ? ` · ${kind === 'order' ? 'Order' : 'Booking'} ${index + 1} of ${count}` : ''}
        </Text>
      </View>
    </View>
  );
}

const SECTION_ICON: Record<BasketKind, React.ComponentProps<typeof Ionicons>['name']> = {
  restaurant: 'restaurant-outline', store: 'basket-outline', campus: 'storefront-outline', stall: 'storefront-outline',
};
const SECTION_FALLBACK_NAME: Record<BasketKind, string> = { restaurant: 'Restaurant', store: 'Grocery shop', campus: 'Campus stall', stall: 'Local store' };

function RestaurantOrderSection({ basket, group, index, count, signedIn, active, orderingClosed, renderItemCard, onRemoveItems, onCheckout }: {
  basket: BasketKind;
  group: StoreGroup;
  index: number;
  count: number;
  signedIn: boolean;
  active: boolean;
  orderingClosed: boolean;
  renderItemCard: (item: any, i: number) => React.ReactNode;
  onRemoveItems: (m: { ids?: string[]; names?: string[] }) => void;
  onCheckout: () => void;
}) {
  const { isDark, colors } = useTheme();
  const dl = useDietLight();
  const { quote, loading, error, refresh } = useBasketQuote(null, signedIn, active, basket, group.storeId || null);
  const txt = colors.text;
  const txtSec = colors.textSecondary;
  const border = colors.border;
  const goldColor = dl.acc;
  const items = group.lines.reduce((n, l) => n + l.quantity, 0);
  const estimate = Math.round(group.lines.reduce((sum, l) => sum + (Number(l.price) || 0) * l.quantity, 0) * 100) / 100;
  const unavailable: { id?: string; name?: string }[] = error?.code === 'ITEMS_UNAVAILABLE' && Array.isArray(error.body?.unavailableItems) ? error.body.unavailableItems : [];
  const storeClosed = error?.code === 'STORE_CLOSED';
  const blocked = signedIn && (orderingClosed || storeClosed || unavailable.length > 0 || error?.code === 'OPTION_INVALID');
  const deliveryFee = Number(quote?.deliveryFee) || 0;
  const platformFee = Number(quote?.platformFee) || 0;
  const vendorDelivers = quote ? quote.fulfilment === 'VENDOR' : basket === 'stall';
  const name = group.storeName || SECTION_FALLBACK_NAME[basket];
  const feeNote = vendorDelivers
    ? `Separate order · ${quote ? `${stallPayCopy(quote.store?.name || name)}` : `${name} delivers it`}`
    : quote
      ? `Separate order · ${deliveryFee > 0 ? `${formatINR(deliveryFee)} delivery` : 'free delivery'}${platformFee > 0 ? ` + ${formatINR(platformFee)} platform fee` : ''}`
      : 'Separate order with its own delivery and platform fee';
  const label = !signedIn
    ? `Checkout ${name} · ${plural(items, 'item')}`
    : orderingClosed || storeClosed
      ? 'Ordering closed'
      : unavailable.length > 0
        ? 'Remove unavailable items first'
        : `Checkout ${name}${quote ? ` · ${formatINR(quote.finalPrice)}` : ''}`;
  return (
    <StaggeredSection delay={(index + 1) * 80} direction="up">
      <View style={{ marginBottom: 8 }}>
        <SectionHead icon={SECTION_ICON[basket]} name={name} items={items} index={index} count={count} kind="order" />
        {group.lines.map((item, i) => <React.Fragment key={item.cartKey || item.id || i}>{renderItemCard(item, i)}</React.Fragment>)}
        <AddMoreFromStore storeId={group.storeId} name={name} />
        <View style={[s.billCard, { backgroundColor: colors.card, borderColor: dl.edge, borderWidth: 1, marginTop: 0 }]}>
          {!signedIn ? (
            <>
              <View style={s.billRow}>
                <Text style={[s.billLabel, { color: txtSec }]}>Item total</Text>
                <Text style={[s.billVal, { color: txt }]}>{formatINR(estimate)}</Text>
              </View>
              <Text style={[s.billNote, { color: txtSec, marginTop: 0 }]}>Sign in to see this order's fees and final bill.</Text>
            </>
          ) : quote ? (
            <View style={{ opacity: loading ? 0.5 : 1 }}>
              <View style={s.billRow}>
                <Text style={[s.billLabel, { color: txtSec }]}>Item total</Text>
                <Text style={[s.billVal, { color: txt }]}>{formatINR(quote.subtotal)}</Text>
              </View>
              <View style={s.billRow}>
                <Text style={[s.billLabel, { color: txtSec }]}>Delivery fee</Text>
                <Text style={[s.billVal, { color: deliveryFee === 0 ? SAVE_GREEN(isDark) : txt }]}>{deliveryFee === 0 ? 'Free' : formatINR(deliveryFee)}</Text>
              </View>
              {platformFee > 0 && (
                <View style={s.billRow}>
                  <Text style={[s.billLabel, { color: txtSec }]}>Platform fee</Text>
                  <Text style={[s.billVal, { color: txt }]}>{formatINR(platformFee)}</Text>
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
                  <Text style={[s.billVal, { color: SAVE_GREEN(isDark) }]}>{formatINR(-Math.abs(Number(disc.amount)))}</Text>
                </View>
              ))}
              <View style={[s.billRow, s.totalRow, { borderTopColor: dl.line }]}>
                <Text style={[s.billLabel, { color: txt, fontSize: 14, fontWeight: '900' }]}>To pay</Text>
                <Text style={[s.totalVal, { fontSize: 19, color: goldColor }]}>{formatINR(quote.finalPrice)}</Text>
              </View>
            </View>
          ) : loading ? (
            <View accessible accessibilityLabel={`Calculating the bill for ${name}`}>
              {[0.42, 0.5].map((w, idx) => (
                <View style={s.billRow} key={idx}>
                  <View style={[s.skelBar, { width: `${w * 100}%` as any, backgroundColor: dl.track }]} />
                  <View style={[s.skelBar, { width: 56, backgroundColor: dl.track }]} />
                </View>
              ))}
            </View>
          ) : error ? (
            <View accessibilityRole="alert">
              <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600', lineHeight: 17, marginBottom: 8 }}>{error.message}</Text>
              {unavailable.length > 0 ? (
                <TouchableOpacity
                  style={[s.bannerBtn, { alignSelf: 'flex-start' }]}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  onPress={() => onRemoveItems({
                    ids: unavailable.map((u) => String(u.id || '')).filter(Boolean),
                    names: unavailable.map((u) => String(u.name || '')).filter(Boolean),
                  })}
                >
                  <Text style={s.bannerBtnText}>Remove unavailable</Text>
                </TouchableOpacity>
              ) : !storeClosed && (
                <TouchableOpacity style={[s.softBtn, { backgroundColor: dl.soft, borderColor: dl.line, marginTop: 0 }]} onPress={refresh} activeOpacity={0.8} accessibilityRole="button">
                  <Ionicons name="refresh" size={14} color={dl.acc} />
                  <Text style={[s.softBtnText, { color: dl.acc }]}>Try again</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : null}
          <View style={[s.noteRow, { marginTop: 6 }]}>
            <Ionicons name="receipt-outline" size={13} color={txtSec} />
            <Text style={[s.billNote, { color: txtSec, flex: 1, marginTop: 0 }]}>{feeNote}</Text>
          </View>
          <ActionPressable
            style={[s.groupCheckoutBtn, { backgroundColor: dl.acc }, blocked && { opacity: 0.55 }]}
            disabled={blocked}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: blocked }}
            onPress={onCheckout}
            sound="click"
          >
            <View style={s.checkoutInner}>
              {blocked && <Ionicons name="lock-closed" size={14} color={dl.onAcc} />}
              <Text style={[s.checkoutText, { color: dl.onAcc, flexShrink: 1 }]} numberOfLines={1}>{label}</Text>
            </View>
          </ActionPressable>
        </View>
      </View>
    </StaggeredSection>
  );
}

/**
 * One campus stall in the Campus store tab (owner, 6 Nov 2026): its items (the stall's In-Campus Booking cart, edited
 * here or on the stall page), the item total and its own Checkout button. Checkout opens the stall's booking screen
 * (modules/campusBooking/CbCartScreen), which books through the campus booking API exactly as before: pickup at the
 * counter, pay the stall by UPI, no delivery fee and no platform fee. Each stall is its own booking.
 */
function CampusStallSection({ group, index, count, signedIn, active, renderItemCard, onCheckout }: {
  group: StoreGroup;
  index: number;
  count: number;
  signedIn: boolean;
  active: boolean;
  renderItemCard: (item: any, i: number) => React.ReactNode;
  onCheckout: () => void;
}) {
  const { isDark, colors } = useTheme();
  const dl = useDietLight();
  const txt = colors.text;
  const txtSec = colors.textSecondary;
  const border = colors.border;
  const goldColor = dl.acc;
  const stallId = group.storeId;
  // The stall's live state (open now, name, menu): items that left the menu are dropped, as on the stall's own cart.
  const [stall, setStall] = useState<{ name: string; isOpen: boolean; closedReason: string | null } | null>(null);
  const [gone, setGone] = useState(false);
  const [soldOutIds, setSoldOutIds] = useState<string[]>([]);
  useEffect(() => {
    if (!active || !stallId) return;
    let cancelled = false;
    (async () => {
      try {
        const d = await cbApi.stall(stallId);
        if (cancelled) return;
        setGone(false);
        setStall({ name: d.stall.name, isOpen: !!d.stall.isOpen, closedReason: d.stall.closedReason || null });
        cbCart.nameStall(stallId, d.stall.name);
        cbCart.refresh(stallId, d.menu);
        setSoldOutIds(d.menu.filter((m) => !m.isAvailable).map((m) => String(m.id)));
      } catch (e: any) {
        if (!cancelled && e?.status === 404) setGone(true);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, stallId]);
  const soldOut = group.lines.filter((l) => soldOutIds.includes(String(l.id))).map((l) => l.name);
  const items = group.lines.reduce((n, l) => n + l.quantity, 0);
  const total = Math.round(group.lines.reduce((sum, l) => sum + (Number(l.price) || 0) * l.quantity, 0) * 100) / 100;
  const name = stall?.name || group.storeName || 'Campus stall';
  const closed = gone || (!!stall && !stall.isOpen);
  const blocked = signedIn && (closed || soldOut.length > 0);
  const label = !signedIn
    ? `Checkout ${name} · ${plural(items, 'item')}`
    : gone
      ? 'Not taking bookings'
      : closed
        ? 'Stall closed now'
        : soldOut.length > 0
          ? 'Remove sold-out items first'
          : `Checkout ${name} · ${formatINR(total)}`;
  return (
    <StaggeredSection delay={(index + 1) * 80} direction="up">
      <View style={{ marginBottom: 8 }}>
        <SectionHead icon="storefront-outline" name={name} items={items} index={index} count={count} kind="booking" />
        {group.lines.map((item, i) => <React.Fragment key={item.cartKey || item.id || i}>{renderItemCard(item, i)}</React.Fragment>)}
        <AddMoreFromStore storeId={group.storeId} name={stall?.name || group.storeName || 'this stall'} campus />
        <View style={[s.billCard, { backgroundColor: colors.card, borderColor: dl.edge, borderWidth: 1, marginTop: 0 }]}>
          <View style={s.billRow}>
            <Text style={[s.billLabel, { color: txtSec }]}>Item total</Text>
            <Text style={[s.billVal, { color: txt }]}>{formatINR(total)}</Text>
          </View>
          <View style={s.billRow}>
            <Text style={[s.billLabel, { color: txtSec }]}>Pickup at the stall</Text>
            <Text style={[s.billVal, { color: SAVE_GREEN(isDark) }]}>No fee</Text>
          </View>
          {gone || closed || soldOut.length > 0 ? (
            <View style={[s.noteRow, { marginTop: 2 }]} accessibilityRole="alert">
              <Ionicons name={soldOut.length > 0 && !closed ? 'alert-circle-outline' : 'time-outline'} size={14} color={soldOut.length > 0 && !closed ? '#EF4444' : txtSec} />
              <Text style={{ flex: 1, fontSize: 12, color: soldOut.length > 0 && !closed ? (isDark ? '#F87171' : '#B91C1C') : txtSec, fontWeight: '700', lineHeight: 17 }}>
                {gone
                  ? 'This stall is not taking bookings right now.'
                  : closed
                    ? (stall?.closedReason || 'The stall is closed right now. You can book when it opens.')
                    : `${soldOut.join(', ')} ${soldOut.length === 1 ? 'is' : 'are'} sold out right now.`}
              </Text>
            </View>
          ) : null}
          <View style={[s.noteRow, { marginTop: 6 }]}>
            <Ionicons name="walk-outline" size={13} color={txtSec} />
            <Text style={[s.billNote, { color: txtSec, flex: 1, marginTop: 0 }]}>Separate booking · pick up at the counter, pay the stall by UPI</Text>
          </View>
          <ActionPressable
            style={[s.groupCheckoutBtn, { backgroundColor: dl.acc }, blocked && { opacity: 0.55 }]}
            disabled={blocked}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: blocked }}
            onPress={onCheckout}
            sound="click"
          >
            <View style={s.checkoutInner}>
              {blocked && <Ionicons name="lock-closed" size={14} color={dl.onAcc} />}
              <Text style={[s.checkoutText, { color: dl.onAcc, flexShrink: 1 }]} numberOfLines={1}>{label}</Text>
            </View>
          </ActionPressable>
        </View>
      </View>
    </StaggeredSection>
  );
}

// Floating checkout button: its offset from the bottom of the screen and a first guess at its height
// (measured on first layout).
const CHECKOUT_BOTTOM = Platform.OS === 'ios' ? 100 : 80;
const CHECKOUT_EST_HEIGHT = 52;

const s = StyleSheet.create({
  container: { flex: 1, paddingTop: Platform.OS === 'android' ? 40 : 50, width: '100%', maxWidth: 600, alignSelf: 'center', position: 'relative' },
  pageTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.2, paddingHorizontal: 16, marginBottom: 16, textAlign: 'center' },
  pageSub: { fontSize: 12, fontWeight: '700', opacity: 0.72, marginTop: 1 },
  clearBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, height: 32, borderRadius: 999, borderWidth: 1 },
  segWrap: { flexDirection: 'row', marginHorizontal: 16, marginTop: -4, marginBottom: 16, padding: 4, gap: 4, borderRadius: 16, borderWidth: 1 },
  // Four tabs: the label sits over its count so each label gets the whole tab width (fits at 130% text).
  seg: { flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 48, paddingHorizontal: 3, paddingVertical: 5, borderRadius: 12, borderWidth: 1, borderColor: 'transparent' },
  segText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.1, alignSelf: 'stretch', textAlign: 'center' },
  segBadge: { minWidth: 22, height: 18, paddingHorizontal: 6, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  segCount: { fontSize: 11, fontWeight: '900', fontVariant: ['tabular-nums'] },
  groupCard: { marginHorizontal: 16, padding: 14, borderRadius: 18, marginBottom: 14, borderWidth: 1 },
  groupMiniBtn: { minWidth: 64, minHeight: 32, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  iconWell42: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  roomStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 20 },
  roomMessage: { fontSize: 12, fontWeight: '600', lineHeight: 16, minHeight: 32, marginBottom: 8 },
  roomCodeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, minHeight: BUTTON.height + 4 },
  roomCodeText: { fontSize: 20, fontWeight: '900', letterSpacing: 1.5, fontVariant: ['tabular-nums'] },
  copyBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 28, borderRadius: 999 },
  emptyBox: { marginHorizontal: 16, marginTop: 20, paddingVertical: 30, paddingHorizontal: 24, borderRadius: 22, alignItems: 'center', borderWidth: 1, ...SHADOWS.card },
  emptyTitle: { fontSize: 18, fontWeight: '900', letterSpacing: -0.2, marginBottom: 8, textAlign: 'center' },
  emptyDesc: { fontSize: 13, textAlign: 'center', lineHeight: 20, marginBottom: 22, paddingHorizontal: 8, maxWidth: 320 },
  exploreBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 24, minHeight: 48, borderRadius: 999, ...SHADOWS.redGlow },
  exploreBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900', letterSpacing: 0.2 },
  otherBaskets: { alignSelf: 'stretch', marginTop: 22, paddingTop: 16, borderTopWidth: 1 },
  otherChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 34, borderRadius: 999, borderWidth: 1 },
  itemCard: { flexDirection: 'row', marginHorizontal: 16, padding: 12, borderRadius: 18, marginBottom: 10, borderWidth: 1, alignItems: 'flex-start', ...SHADOWS.card },
  itemImg: { width: 64, height: 64, borderRadius: 14, marginRight: 12 },
  itemInfo: { flex: 1, minWidth: 0, paddingRight: 8 },
  itemName: { fontSize: 14, fontWeight: '800', lineHeight: 19, letterSpacing: -0.1 },
  itemPrice: { fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },
  itemEach: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  addedByPill: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, marginTop: 5, maxWidth: '100%' },
  afterShopPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  removeBtn: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  skelBar: { height: 12, borderRadius: 6 },
  qtyWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, padding: 3, borderWidth: 1 },
  qtyBtn: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', ...SHADOWS.card },
  qtyText: { fontSize: 16, fontWeight: '800' },
  qtyNum: { fontSize: 15, fontWeight: '900', minWidth: 22, textAlign: 'center', fontVariant: ['tabular-nums'] },
  billCard: { marginHorizontal: 16, padding: 16, borderRadius: 18, marginTop: 8, ...SHADOWS.card },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  // ZenWe section signature: a 4px brand accent bar before the title.
  accentBar: { width: 4, height: 16, borderRadius: 2 },
  cardHeadText: { flex: 1, fontSize: 14, fontWeight: '900', letterSpacing: -0.1 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 9 },
  billLabel: { fontSize: 13, fontWeight: '700', letterSpacing: 0.1 },
  billVal: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  totalRow: { borderTopWidth: 1, borderStyle: 'dashed', paddingTop: 12, marginTop: 4 },
  totalVal: { fontSize: 22, fontWeight: '900', letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  savePill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 999, marginTop: 2, marginBottom: 6 },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 4 },
  billNote: { fontSize: 12, fontWeight: '600', lineHeight: 17, marginTop: 4 },
  softBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: 14, minHeight: 34, borderRadius: 999, borderWidth: 1, marginTop: 10 },
  softBtnText: { fontSize: 12, fontWeight: '900', letterSpacing: 0.2 },
  joinInputRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  joinInput: { flex: 1, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, fontWeight: '800', letterSpacing: 1 },
  joinSubmit: { paddingHorizontal: 18, minHeight: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  joinSubmitText: { fontSize: 13, fontWeight: '900', letterSpacing: 0.2 },
  activeRoomCard: { width: '100%' },
  liveRing: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#10B981' },
  disconnectBtn: { paddingHorizontal: 14, height: 36, justifyContent: 'center', borderRadius: 999, backgroundColor: 'rgba(239, 68, 68, 0.1)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.25)' },
  disconnectText: { fontSize: 12, fontWeight: '900', color: '#EF4444', letterSpacing: 0.2 },
  checkoutBtnContainer: {
    position: 'absolute',
    bottom: CHECKOUT_BOTTOM,
    left: 16,
    right: 16,
    zIndex: 100,
  },
  checkoutBtn: {
    minHeight: 56,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.redGlow,
  },
  checkoutInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch' },
  checkoutText: { fontSize: 15, fontWeight: '900', color: '#fff', letterSpacing: 0.2 },
  checkoutAmt: { marginLeft: 'auto', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  checkoutAmtText: { fontSize: 14, fontWeight: '900', fontVariant: ['tabular-nums'] },
  groupCheckoutBtn: { marginTop: 12, minHeight: 50, paddingVertical: 13, paddingHorizontal: 12, borderRadius: 14, alignItems: 'center', justifyContent: 'center', ...SHADOWS.redGlow },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 10 },
  sectionIcon: { width: 34, height: 34, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  multiRestBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  bannerIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  multiRestTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.1,
    marginBottom: 2,
  },
  // lineHeight was 12 on 12 px text, which clipped descenders on two-line messages.
  multiRestSub: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  bannerBtn: { backgroundColor: '#DC2626', paddingHorizontal: 14, minHeight: 32, justifyContent: 'center', borderRadius: 999 },
  bannerBtnText: { color: '#fff', fontSize: 12, fontWeight: '900', letterSpacing: 0.2 },
  instructionsCard: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 12,
    padding: 16,
    borderRadius: 18,
    ...SHADOWS.card,
  },
  instructionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
  },
});
