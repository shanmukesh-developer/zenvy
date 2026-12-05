import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Platform, RefreshControl } from 'react-native';
import ActivityIndicator from '../components/ZenLoader'; // ZenWe loader (bowl + steam) in place of the circular spinner
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLORS, SHADOWS, RADIUS, surfaceLift } from '../constants/theme';
import { useDietLight } from '../components/local/dietLightTheme';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useDietary } from '../context/DietaryContext';
import { StaggeredSection, BounceIn } from '../components/AnimatedSection';
import DopaminePressable from '../components/DopaminePressable';
import { LinearGradient } from 'expo-linear-gradient';
import { apiFetch } from '../utils/auth';
import { useLiveSync } from '../utils/useLiveSync';
import { campusHrefForNotification } from '../modules/campus/campusLinks';
import { rentalHrefForNotification } from '../modules/rentals/rentalLinks';
import { autoRideHrefForNotification } from '../modules/autoRide/autoRideLinks';
import { corideHrefForNotification } from '../modules/corideV2/coRideLinks';
import { campusEventHrefForNotification } from '../modules/campusEvents/campusEventLinks';
import { safeId } from '../utils/ids';
import { Ionicons } from '@expo/vector-icons';
import { formatISTDate } from '../utils/format';
import { useTopInset } from '../utils/useTopInset';
import { mixHex } from '../utils/themeNow';
import { SkeletonList } from '../modules/others/motion';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  timestamp: string;
  type: string;
  read: boolean;
  isVeg?: boolean;
  orderId?: string;
  /** Routing info from the push (chatId, screen, ...) for campus / friends notifications. */
  data?: any;
}

const LOCAL_KEY = 'zenvy_notifications';

// Signed-in users: the list comes from the server (GET /api/notifications), so pushes that
// arrived while the app was closed are here too. Guests only have this device's announcements.
// Older app versions seeded made-up sample alerts with ids 'default-*'; they are purged on load.
const isLegacySample = (n: any) => typeof n?.id === 'string' && n.id.startsWith('default-');

const PAGE_SIZE = 30;

const fromServer = (n: any): NotificationItem => ({
  id: String(n.id || n._id),
  title: n.title || '',
  body: n.body || '',
  timestamp: n.createdAt || '',
  type: n.type || 'info',
  read: !!n.read,
  orderId: n.orderId || n.data?.orderId || undefined,
  data: n.data && typeof n.data === 'object' ? n.data : undefined,
});

const markLocalAllRead = () => {
  AsyncStorage.getItem(LOCAL_KEY).then(stored => {
    if (!stored) return;
    try {
      const list = JSON.parse(stored);
      if (Array.isArray(list)) {
        AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(list.map((n: any) => ({ ...n, read: true })))).catch(() => {});
      }
    } catch {}
  }).catch(() => {});
};

export default function NotificationsScreen() {
  // Real status-bar inset, never less than the old fixed padding (utils/useTopInset)
  const topPad = useTopInset();
  const router = useRouter();
  const { isDark, colors } = useTheme();
  const d = useDietLight();
  const { user } = useAuth();
  const { dietMode } = useDietary();
  const signedIn = !!user;
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Paging: 30 at a time from the server (GET /api/notifications?before=), "Load older" at the end
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const mountedRef = useRef(true);
  const signedInRef = useRef(signedIn);
  signedInRef.current = signedIn;

  // Owner, 24 Nov 2026: notifications the user has seen count as read without pressing "Mark all read".
  // Every load that shows unread ones marks them read on the server / this phone (markSeen); this visit
  // still highlights them as new, and the Home bell badge clears when the user goes back.
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);


  const loadLocal = async (): Promise<NotificationItem[]> => {
    const stored = await AsyncStorage.getItem(LOCAL_KEY);
    let parsed: any = [];
    try { parsed = stored ? JSON.parse(stored) : []; } catch { parsed = []; }
    const list: NotificationItem[] = Array.isArray(parsed) ? parsed : [];
    const loaded = list.filter(n => n && !isLegacySample(n) && (n.title || n.body));
    if (loaded.length !== list.length) {
      await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(loaded));
    }
    return loaded;
  };

  const loadNotifications = async () => {
    try {
      let list: NotificationItem[];
      if (signedIn) {
        try {
          const res = await apiFetch(`/api/notifications?limit=${PAGE_SIZE}`);
          const data = await res.json().catch(() => null);
          if (!res.ok || !data || !Array.isArray(data.notifications)) throw new Error(`status ${res.status}`);
          list = data.notifications.map(fromServer);
          if (mountedRef.current) setHasMore(data.hasMore === true || (data.hasMore === undefined && list.length >= PAGE_SIZE));
          if (mountedRef.current) setLoadError(null);
        } catch (e) {
          console.warn('Notifications sync error:', e);
          // Show what this phone received while we can't reach Zenvy.
          list = await loadLocal();
          if (mountedRef.current) setLoadError("Couldn't refresh your notifications. Pull down to try again.");
        }
      } else {
        list = await loadLocal();
        if (mountedRef.current) setHasMore(false);
      }
      list.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
      if (mountedRef.current) setNotifications(list);
      if (list.some((n) => !n.read)) markSeen();
    } catch (e) {
      console.error('Error loading notifications:', e);
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  // Older notifications: the page before the oldest one on screen
  const loadOlder = async () => {
    if (!signedIn || loadingMore) return;
    const oldest = notifications[notifications.length - 1]?.timestamp;
    if (!oldest) { setHasMore(false); return; }
    setLoadingMore(true);
    try {
      const res = await apiFetch(`/api/notifications?limit=${PAGE_SIZE}&before=${encodeURIComponent(String(oldest))}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !Array.isArray(data.notifications)) throw new Error(`status ${res.status}`);
      const page: NotificationItem[] = data.notifications.map(fromServer);
      if (!mountedRef.current) return;
      setNotifications((cur) => {
        const ids = new Set(cur.map((n) => n.id));
        return [...cur, ...page.filter((n) => !ids.has(n.id))];
      });
      setHasMore(data.hasMore === true && page.length > 0);
    } catch {
      if (mountedRef.current) Alert.alert("Couldn't load older notifications", 'Check your connection and try again.');
    } finally {
      if (mountedRef.current) setLoadingMore(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadNotifications();
  };

  // Live sync: admin broadcasts / announcements land in the list without a pull-to-refresh
  useLiveSync({
    types: ['announcement'],
    onChange: () => { loadNotifications(); },
  });

  const saveLocal = (list: NotificationItem[]) => {
    if (signedIn) return;
    AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(list)).catch(() => {});
  };

  // Seen = read, quietly: the list keeps its "new" look for this visit; a failure is retried on the next load.
  const markSeen = () => {
    markLocalAllRead();
    if (signedInRef.current) apiFetch('/api/notifications/read-all', { method: 'PUT' }).catch(() => {});
  };

  const markAllAsRead = async () => {
    const before = notifications;
    const updated = notifications.map(n => ({ ...n, read: true }));
    setNotifications(updated);
    markLocalAllRead();
    if (signedIn) {
      // Shown at once; when the server does not take it, the dots come back now and the user is told (3 Nov 2026:
      // a failure was silent and the dots came back on the next refresh).
      try {
        const res = await apiFetch('/api/notifications/read-all', { method: 'PUT' });
        if (!res.ok) throw new Error(String(res.status));
      } catch {
        setNotifications(before);
        Alert.alert("Couldn't mark them as read", 'Check your connection and try again.');
      }
    } else {
      saveLocal(updated);
    }
  };

  const clearAllNotifications = () => {
    Alert.alert(
      'Clear notifications',
      'Clear your whole notification history?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear all',
          style: 'destructive',
          onPress: async () => {
            const previous = notifications;
            setNotifications([]);
            AsyncStorage.setItem(LOCAL_KEY, JSON.stringify([])).catch(() => {});
            if (!signedIn) return;
            try {
              const res = await apiFetch('/api/notifications', { method: 'DELETE' });
              if (!res.ok) throw new Error(`status ${res.status}`);
            } catch {
              if (mountedRef.current) setNotifications(previous);
              Alert.alert('Could not clear', 'Please check your connection and try again.');
            }
          }
        }
      ]
    );
  };

  const deleteNotification = async (id: string) => {
    const previous = notifications;
    const updated = notifications.filter(n => n.id !== id);
    setNotifications(updated);
    if (!signedIn) {
      saveLocal(updated);
      return;
    }
    try {
      const res = await apiFetch(`/api/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new Error(`status ${res.status}`);
    } catch {
      if (mountedRef.current) setNotifications(previous);
      Alert.alert("Couldn't delete", 'Try again.');
    }
  };

  const handleNotificationPress = async (n: NotificationItem) => {
    // 1. Mark as read
    if (!n.read) {
      const updated = notifications.map(item => item.id === n.id ? { ...item, read: true } : item);
      setNotifications(updated);
      if (signedIn) {
        apiFetch(`/api/notifications/${encodeURIComponent(n.id)}/read`, { method: 'PUT' }).catch(() => {});
      } else {
        saveLocal(updated);
      }
    }

    // 2. Contextual navigation
    if (n.type === 'CAMPUS_BOOKING') {
      // In-Campus Booking updates open that booking (pushes carry bookingId, never an orderId).
      const bid = safeId(n.data?.bookingId);
      router.push((bid ? `/campus-booking/order/${bid}` : '/campus-booking/bookings') as any);
    } else if (safeId(n.orderId)) {
      router.push(`/tracking/${safeId(n.orderId)}` as any);
    } else if (n.type === 'SUPPORT_TICKET') {
      router.push('/support' as any);
    } else if (n.type === 'SERVICE_QUOTE' || n.type === 'SERVICE_STATUS') {
      // Quote / final price / status update on a service booking: open it in Orders > Services (status rows carry
      // only a bookingId, so they used to fall through to a bare alert)
      const bid = safeId(n.data?.bookingId);
      router.push({ pathname: '/(tabs)/orders', params: bid ? { segment: 'services', bookingId: bid } : { segment: 'services' } } as any);
    } else if (n.type === 'ORDER_STATUS' || n.type === 'ORDER_UPDATE') {
      router.push('/(tabs)/orders' as any);
    } else if (n.type === 'SPIN_EARNED' || n.type === 'WALL_WINNER_REWARD') {
      router.push('/rewards' as any);
    } else if (campusEventHrefForNotification(n.type, n.data)) {
      // Campus Events registrations, tickets, team invitations, event updates and organizer reviews
      router.push(campusEventHrefForNotification(n.type, n.data) as any);
    } else if (corideHrefForNotification(n.type, n.data)) {
      // Co-Ride regular rides, reminders and cancellations
      router.push(corideHrefForNotification(n.type, n.data) as any);
    } else if (autoRideHrefForNotification(n.type, n.data)) {
      // Zenvy Auto-Ride bookings, full-auto requests and trip updates
      router.push(autoRideHrefForNotification(n.type, n.data) as any);
    } else if (rentalHrefForNotification(n.type, n.data)) {
      // Rental requests, confirmations, reminders, licence and listing reviews
      router.push(rentalHrefForNotification(n.type, n.data) as any);
    } else if (campusHrefForNotification(n.type, n.data)) {
      // Friend requests, chats, verification results, birthdays and The Wall open the right Campus screen
      router.push(campusHrefForNotification(n.type, n.data) as any);
    } else if (n.type === 'PG_BOOKING_STATUS' || n.type === 'PG_BOOKING') {
      // A PG decision on the student's booking: their bookings (the server sends bookingId / hostelId, never pgId).
      router.push('/pg/bookings' as any);
    } else if (n.type === 'BADGE') {
      router.push('/rewards' as any);
    } else if (n.type === 'PROMO' || n.type === 'SURGE' || n.type === 'abandoned_cart' || n.type === 'streak_nudge') {
      router.push('/(tabs)' as any);
    } else if (n.title || n.body) {
      // Nothing to open for this one, so show the full message.
      Alert.alert(n.title || 'Notification', n.body || undefined);
    }
  };

  const formatTime = (isoString: string) => {
    const date = new Date(isoString);
    if (!isoString || Number.isNaN(date.getTime())) return '';
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;

    if (formatISTDate(date) === formatISTDate(new Date(now.getTime() - 86400000))) {
      return 'Yesterday';
    }

    return formatISTDate(date);
  };

  const getIconForType = (type: string): React.ComponentProps<typeof Ionicons>['name'] => {
    switch (type) {
      case 'emergency': return 'alert-circle-outline';
      case 'warning': return 'warning-outline';
      case 'promo': case 'PROMO': case 'campaign': return 'gift-outline';
      case 'info': case 'global_broadcast': return 'megaphone-outline';
      case 'friend_accepted': case 'FRIEND_ACCEPTED': case 'FRIEND_REQUEST': return 'people-outline';
      case 'FRIEND_NUDGE': return 'hand-left-outline';
      case 'CAMPUS_VERIFICATION': return 'school-outline';
      case 'chat_message': case 'NEW_CHAT_MESSAGE': return 'chatbubble-outline';
      case 'ORDER_UPDATE': case 'ORDER_STATUS': return 'bicycle-outline';
      case 'GATE_ARRIVAL': return 'notifications-outline';
      case 'SUPPORT_TICKET': return 'help-buoy-outline';
      case 'SERVICE_QUOTE': return 'pricetag-outline';
      case 'SERVICE_STATUS': return 'construct-outline';
      case 'PG_BOOKING_STATUS': case 'PG_BOOKING': return 'home-outline';
      case 'BADGE': case 'WALL_WINNER_REWARD': return 'trophy-outline';
      case 'SPIN_EARNED': return 'sync-outline';
      case 'streak_nudge': return 'flame-outline';
      case 'BIRTHDAY_ALERT': return 'gift-outline';
      case 'abandoned_cart': return 'basket-outline';
      default: return 'megaphone-outline';
    }
  };

  // One colour per kind of alert: red for emergencies, amber for warnings, green for good news (friends,
  // badges, rewards), the diet accent for everything else. Dark mode uses the lighter shade of each.
  const getTypeColors = (type: string) => {
    switch (type) {
      case 'emergency': return [isDark ? '#F87171' : '#DC2626', ''];
      case 'warning': case 'SURGE': return [isDark ? '#FBBF24' : '#B45309', ''];
      case 'friend_accepted': case 'FRIEND_ACCEPTED': case 'BADGE': case 'WALL_WINNER_REWARD': case 'SPIN_EARNED':
        return [isDark ? '#34D399' : '#047857', ''];
      default: return [d.acc, ''];
    }
  };

  const txt = colors.text;
  const txtSec = colors.textSecondary;
  // Owner, 10 Nov 2026: the app's one diet look (light band header, diet page, white cards, the diet accent).
  const bg = d.page;
  const cardBg = d.card;
  const border = colors.border;
  const goldColor = d.acc;
  const hair = isDark ? d.edge : d.line;
  // Readable red for destructive actions and errors on both the light band and dark surfaces.
  const dangerInk = isDark ? '#F87171' : '#B91C1C';

  const nonVegWords = ['chicken', 'mutton', 'meat', 'beef', 'pork', 'fish', 'prawn', 'wings', 'tandoori chicken', 'shawarma'];
  const displayedNotifications = notifications.filter(n => {
    // Veg mode hides non-veg promotions only, never announcements ('info') or the user's own order or account alerts.
    const isPromo = ['promo', 'PROMO', 'SURGE'].includes(n.type);
    if (dietMode === 'veg' && isPromo) {
      const text = (n.title + ' ' + n.body).toLowerCase();
      const hasNonVeg = nonVegWords.some(word => text.includes(word));
      if (hasNonVeg) return false;
    }
    return true;
  });

  const unreadCount = displayedNotifications.filter(n => !n.read).length;
  // "New" (unread when this visit opened) first, then "Earlier": the list reads like an inbox, not one long stack.
  const newOnes = displayedNotifications.filter(n => !n.read);
  const earlier = displayedNotifications.filter(n => n.read);
  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as any);
    }
  };

  const renderCard = (n: NotificationItem, idx: number) => {
    const indicatorColor = getTypeColors(n.type)[0];
    const time = formatTime(n.timestamp);
    return (
      <DopaminePressable
        key={n.id || String(idx)}
        activeScale={0.98}
        sound="click"
        onPress={() => handleNotificationPress(n)}
        accessibilityRole="button"
        accessibilityLabel={`${n.read ? '' : 'New. '}${n.title}. ${n.body}${time ? `. ${time}` : ''}`}
        style={[
          s.card,
          {
            backgroundColor: n.read ? cardBg : (isDark ? mixHex(cardBg, indicatorColor, 0.08) : mixHex('#FFFFFF', indicatorColor, 0.04)),
            borderColor: n.read ? hair : mixHex(isDark ? cardBg : '#FFFFFF', indicatorColor, 0.35),
          },
          surfaceLift(isDark),
        ]}
      >
        <View style={s.cardHeader}>
          <View style={[s.iconBadge, { backgroundColor: isDark ? mixHex(cardBg, indicatorColor, 0.18) : mixHex('#FFFFFF', indicatorColor, 0.1) }]}>
            <Ionicons name={getIconForType(n.type)} size={20} color={indicatorColor} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={s.titleRow}>
              {/* A dot, not a thicker left border: the card no longer jumps sideways when it turns read */}
              {!n.read ? <View style={[s.unreadDot, { backgroundColor: indicatorColor }]} /> : null}
              <Text style={[s.cardTitle, { color: txt }, !n.read && { fontWeight: '800' }]} numberOfLines={2}>
                {n.title || 'Notification'}
              </Text>
              {time ? <Text style={[s.timeText, { color: !n.read ? indicatorColor : txtSec }]}>{time}</Text> : null}
            </View>
            {n.body ? (
              <Text style={[s.cardBody, { color: n.read ? txtSec : txt }]} numberOfLines={3}>
                {n.body}
              </Text>
            ) : null}
          </View>

          <TouchableOpacity
            style={s.deleteBtn}
            onPress={() => deleteNotification(n.id)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={`Delete notification: ${n.title || 'notification'}`}
          >
            <Ionicons name="close" size={16} color={txtSec} />
          </TouchableOpacity>
        </View>
      </DopaminePressable>
    );
  };

  const groupHead = (label: string, count: number) => (
    <View style={s.groupHead}>
      <View style={[s.groupBar, { backgroundColor: goldColor }]} />
      <Text style={[s.groupHeadText, { color: isDark ? txt : d.dk }]} accessibilityRole="header">{label}</Text>
      <View style={[s.groupCount, { backgroundColor: d.soft }]}>
        <Text style={[s.groupCountText, { color: goldColor }]}>{count}</Text>
      </View>
    </View>
  );

  return (
    <View style={[s.container, { paddingTop: topPad, backgroundColor: d.top }]}>
      {/* Header */}
      <View style={[s.header, { backgroundColor: d.top }]}>
        <TouchableOpacity
          style={[s.backBtn, { borderColor: d.line, backgroundColor: d.card }]}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          onPress={goBack}
        >
          <Ionicons name="chevron-back" size={20} color={d.dk} />
        </TouchableOpacity>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.subText, { color: goldColor }]} accessibilityLiveRegion="polite">
            {loading ? 'Checking…' : unreadCount > 0 ? `${unreadCount} new` : 'All caught up'}
          </Text>
          <Text style={[s.title, { color: d.dk }]} accessibilityRole="header">Notifications</Text>
        </View>
        {notifications.length > 0 && (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {unreadCount > 0 ? (
            <TouchableOpacity onPress={markAllAsRead} style={[s.actionHeaderBtn, { backgroundColor: d.card, borderColor: d.line }]} accessibilityRole="button" accessibilityLabel="Mark all read">
              <Ionicons name="checkmark-done" size={14} color={goldColor} />
              <Text style={[s.actionHeaderBtnText, { color: goldColor }]}>Read all</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity onPress={clearAllNotifications} style={[s.actionHeaderBtn, { backgroundColor: d.card, borderColor: d.line }]} accessibilityRole="button" accessibilityLabel="Clear all notifications">
            <Ionicons name="trash-outline" size={14} color={dangerInk} />
            <Text style={[s.actionHeaderBtnText, { color: dangerInk }]}>Clear</Text>
          </TouchableOpacity>
        </View>
        )}
      </View>

      {loadError && !loading ? (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleRefresh}
          style={[s.errorBanner, { backgroundColor: isDark ? 'rgba(248,113,113,0.12)' : '#FEF2F2', borderColor: isDark ? 'rgba(248,113,113,0.3)' : '#FECACA' }]}
          accessibilityRole="button"
          accessibilityLabel={`${loadError} Tap to try again`}
        >
          <Ionicons name="cloud-offline-outline" size={16} color={dangerInk} />
          <Text style={[s.errorBannerText, { color: dangerInk }]}>{loadError}</Text>
          <Ionicons name="refresh" size={16} color={dangerInk} />
        </TouchableOpacity>
      ) : null}

      {/* Main Content */}
      {loading ? (
        <View style={[s.loadingWrap, { backgroundColor: bg }]} accessibilityLabel="Loading notifications">
          <SkeletonList count={5} height={78} />
        </View>
      ) : displayedNotifications.length === 0 ? (
        <ScrollView
          style={{ backgroundColor: bg }}
          contentContainerStyle={[s.center, { flexGrow: 1 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={goldColor} colors={[goldColor]} />}
        >
          <BounceIn>
            <View style={s.emptyState}>
              <View style={[s.emptyIconWell, { backgroundColor: d.soft }]}>
                <Ionicons name="notifications-outline" size={34} color={goldColor} />
              </View>
              <Text style={[s.emptyTitle, { color: txt }]}>{signedIn ? "You're all caught up" : 'No notifications yet'}</Text>
              <Text style={[s.emptyDesc, { color: txtSec }]}>
                {signedIn
                  ? 'Order updates, deliveries and campus announcements will show here. Pull down to refresh.'
                  : 'Sign in to get updates on your orders here, on any phone.'}
              </Text>
              {!signedIn ? (
                <TouchableOpacity
                  style={[s.emptyBtn, { backgroundColor: goldColor }]}
                  onPress={() => router.push('/login' as any)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                >
                  <Text style={[s.emptyBtnText, { color: d.onAcc }]}>Sign in</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </BounceIn>
        </ScrollView>
      ) : (
        <ScrollView
          style={{ flex: 1, backgroundColor: bg }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={goldColor} colors={[goldColor]} />}
        >
          <StaggeredSection delay={50} direction="up">
            {newOnes.length > 0 ? (
              <>
                {groupHead('New', newOnes.length)}
                <View style={s.list}>{newOnes.map(renderCard)}</View>
              </>
            ) : null}
            {earlier.length > 0 ? (
              <>
                {groupHead(newOnes.length > 0 ? 'Earlier' : 'Recent', earlier.length)}
                <View style={s.list}>{earlier.map(renderCard)}</View>
              </>
            ) : null}
          </StaggeredSection>
          {signedIn && hasMore ? (
            <TouchableOpacity
              style={[s.olderBtn, { backgroundColor: cardBg, borderColor: hair }, surfaceLift(isDark), loadingMore && { opacity: 0.8 }]}
              onPress={loadOlder}
              disabled={loadingMore}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Load older notifications"
              accessibilityState={{ busy: loadingMore }}
            >
              {loadingMore ? <ActivityIndicator size="small" color={goldColor} /> : (
                <>
                  <Ionicons name="time-outline" size={15} color={goldColor} />
                  <Text style={[s.olderBtnText, { color: goldColor }]}>Load older notifications</Text>
                </>
              )}
            </TouchableOpacity>
          ) : (
            <View style={s.endRow}>
              <View style={[s.endLine, { backgroundColor: hair }]} />
              <Text style={[s.endText, { color: txtSec }]}>No older notifications</Text>
              <View style={[s.endLine, { backgroundColor: hair }]} />
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, paddingTop: Platform.OS === 'android' ? 40 : 50 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12
  },
  subText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  title: { fontSize: 20, fontWeight: '900', letterSpacing: -0.2 },

  actionHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionHeaderBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  errorBannerText: { flex: 1, fontSize: 12.5, fontWeight: '700', lineHeight: 17 },

  loadingWrap: { flex: 1, padding: 16 },

  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },

  emptyState: {
    alignItems: 'center',
  },
  emptyIconWell: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 270,
  },
  emptyBtn: { marginTop: 18, minHeight: 44, paddingHorizontal: 28, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  emptyBtnText: { fontSize: 14, fontWeight: '800' },

  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },

  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, marginBottom: 10 },
  groupBar: { width: 4, height: 16, borderRadius: 2 },
  groupHeadText: { fontSize: 15, fontWeight: '800' },
  groupCount: { minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  groupCountText: { fontSize: 11.5, fontWeight: '800', fontVariant: ['tabular-nums'] },

  list: {
    gap: 10,
    marginBottom: 18,
  },

  card: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },

  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },

  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 3,
  },

  unreadDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },

  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
    flex: 1,
  },

  timeText: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 2,
    marginLeft: 4,
  },

  cardBody: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },

  olderBtn: { flexDirection: 'row', gap: 6, alignSelf: 'center', marginTop: 2, marginBottom: 24, paddingHorizontal: 20, height: 44, minWidth: 220, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 1 },
  olderBtnText: { fontSize: 13, fontWeight: '700' },
  endRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, marginBottom: 20 },
  endLine: { flex: 1, height: StyleSheet.hairlineWidth },
  endText: { fontSize: 12, fontWeight: '600' },
  deleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
    marginTop: -4,
    marginRight: -6,
  }
});
