import TabBackButton from '../../components/TabBackButton';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
  Image,
  Modal,
  TextInput,
  Alert,
  RefreshControl,
  Share,
  Linking,
  Switch,
  Animated,
} from 'react-native';
import ActivityIndicator from '../../components/ZenLoader'; // ZenWe loader (bowl + steam) in place of the circular spinner
import { KeyboardAvoidingView } from '../../components/KeyboardAvoidingView';
import Clipboard from '@react-native-clipboard/clipboard';
import { useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { COLORS, SHADOWS, surfaceLift } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useDietary, DietPrefs } from '../../context/DietaryContext';
import AmbientBackground from '../../components/AmbientBackground';
import { useDietLight } from '../../components/local/dietLightTheme';
import { fetchSpinProgress, type SpinProgress } from '../../utils/spinProgress';
import { ORDERS_PER_SPIN } from '../../utils/spinRules';
import { useLaunchSections } from '../../utils/launchSections';
import { StaggeredSection } from '../../components/AnimatedSection';
import { apiFetch, getToken } from '../../utils/auth';
import { newIdempotencyKey } from '../../context/CartContext';
import { API_URL, ENDPOINTS } from '../../constants/api';
import { usePhoneOtp, PhoneProof } from '../../utils/phoneOtp';
let Notifications: any = null;
try {
  Notifications = require('expo-notifications');
} catch (e: any) {
  console.warn('expo-notifications not available:', e.message);
}
import Constants from 'expo-constants';
import { pickAndUploadImage, alertUploadError } from '../../utils/imageUpload';
import DeleteAccountModal from '../../components/DeleteAccountModal';
import ProfileSettingsSection from '../../components/ProfileSettingsSection';
import { cleanRoom, cleanBlock, formatHostel, useCampusHostelBlocks, HOSTEL_BLOCK_MAX, ROOM_NUMBER_MAX } from '../../utils/hostel';
import { useCollege } from '../../utils/college';
import { openLegal, LEGAL_LABELS, LegalPage } from '../../utils/legal';
import { formatINR, formatCount, plural } from '../../utils/format';
import { getSoundsEnabled, setSoundsEnabled, onSoundSettingChange } from '../../utils/sounds';
import { loadPushPrefs, savePushPrefs, DEFAULT_PUSH_PREFS, PUSH_CATEGORY_ROWS, PushPrefs, PushCategory } from '../../utils/pushPrefs';
import { Ionicons } from '@expo/vector-icons';
import { useTopInset } from '../../utils/useTopInset';
import StatusBarScrim from '../../components/StatusBarScrim';
import { PressScale, ProgressBar, SkeletonList } from '../../modules/others/motion';
import { mixHex } from '../../utils/themeNow';

import { MOBILE_INPUT_MAX, tenDigitMobile } from '../../utils/indianMobile';
const PHONE_RE = /^[6-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Edit profile rules (10 Nov 2026): letters (any script), spaces and . ' - only; rooms like 304, B-214, 12A.
const NAME_RE = /^[\p{L}][\p{L}\p{M} .'-]*$/u;
const ROOM_RE = /^[A-Za-z0-9][A-Za-z0-9 /-]*$/;
const CITY_RE = /^[\p{L}][\p{L}\p{M} .'-]*$/u;
type EditField = 'name' | 'phone' | 'email' | 'photo' | 'block' | 'room' | 'city' | 'address';
const BIO_MAX = 160;
// Diet filter <-> account dietaryPreference (PUT /api/users/profile accepts None/Veg/Eggetarian/Non-Veg)
const DIET_TO_SERVER: Record<string, string> = { all: 'None', veg: 'Veg', egg: 'Eggetarian', eggarian: 'Eggetarian', 'non-veg': 'Non-Veg', nonveg: 'Non-Veg' };
const SERVER_TO_DIET: Record<string, DietPrefs['mode']> = { None: 'all', Veg: 'veg', Eggetarian: 'egg', 'Non-Veg': 'non-veg' };
const APP_VERSION = Constants.expoConfig?.version || '1.0.0';

// Mirrors backend/services/BadgeService.js (ORDERS badges are earned on completedOrders).
const TIER_STYLE: Record<string, { emoji: string; color: string }> = {
  Bronze: { emoji: '🥉', color: '#D97706' },
  Silver: { emoji: '🥈', color: '#9CA3AF' },
  Gold: { emoji: '🥇', color: '#EAB308' },
  Platinum: { emoji: '💠', color: '#A855F7' },
  Diamond: { emoji: '💎', color: '#38BDF8' },
  Elite: { emoji: '👑', color: '#F59E0B' },
};

const BADGE_INFO: Record<string, { tier: string; desc: string }> = {
  'Bronze Beginner': { tier: 'Bronze', desc: '5 orders delivered' },
  'Silver Scaler': { tier: 'Silver', desc: '15 orders delivered' },
  'Gold Grafter': { tier: 'Gold', desc: '50 orders delivered' },
  'Platinum Pro': { tier: 'Platinum', desc: '100 orders delivered' },
  'Diamond Devotee': { tier: 'Diamond', desc: '250 orders delivered' },
  'Elite Eater': { tier: 'Elite', desc: '500 orders delivered' },
  'Bronze Bat': { tier: 'Bronze', desc: '3 late-night orders' },
  'Silver Shadow': { tier: 'Silver', desc: '10 late-night orders' },
  'Gold Ghost': { tier: 'Gold', desc: '25 late-night orders' },
  'Platinum Phantom': { tier: 'Platinum', desc: '75 late-night orders' },
  'Diamond Drifter': { tier: 'Diamond', desc: '150 late-night orders' },
  'Bronze Believer': { tier: 'Bronze', desc: '3-day order streak' },
  'Silver Streaker': { tier: 'Silver', desc: '7-day order streak' },
  'Gold Guardian': { tier: 'Gold', desc: '21-day order streak' },
  'Platinum Persistence': { tier: 'Platinum', desc: '50-day order streak' },
  'Diamond Dynamo': { tier: 'Diamond', desc: '100-day order streak' },
};

function badgeVisual(name: string) {
  const info = BADGE_INFO[name];
  const tier = info?.tier || Object.keys(TIER_STYLE).find((t) => name.startsWith(t)) || '';
  const style = TIER_STYLE[tier] || { emoji: '🏅', color: '#A855F7' };
  return { ...style, desc: info?.desc || 'Badge unlocked' };
}

function digitsOnly(v: string, max = 10) {
  return v.replace(/\D/g, '').slice(-max);
}

/** The user's own photo, or initials when there is none / it fails to load. Never a stock face. */
function Avatar({ uri, style, fallback }: { uri?: string | null; style: any; fallback: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [uri]);
  if (!uri || failed) return <>{fallback}</>;
  return <Image source={{ uri }} style={style} onError={() => setFailed(true)} />;
}

type StatsState = 'loading' | 'ready' | 'error';


// Wallet gifts / P2P transfers are turned off (owner decision: refund credit is not transferable).
const WALLET_GIFTS_ENABLED: boolean = false;
export default function ProfileScreen() {
  // Real status-bar inset, never less than the old fixed padding (utils/useTopInset)
  const topPad = useTopInset();
  // Status-bar backdrop once the page scrolls under the clock (phone test 6 Dec 2026).
  const scrollY = useRef(new Animated.Value(0)).current;
  const { user, setUser, logout } = useAuth();
  const { isDark, toggleTheme, colors } = useTheme();
  const router = useRouter();
  const userId = user?._id || user?.id;

  // Color Palette mappings
  // Owner, 10 Nov 2026: Profile keeps its layout but takes the app's new look (Local / Basket / Orders): the light
  // diet band and page, glass cards and the diet accent. Gold stays only for rewards (badge, points, progress).
  const d = useDietLight();
  // Deals & spin follows the admins' Deals switch (utils/launchSections; unknown = shown).
  const dealsOn = useLaunchSections().on('deals');
  const bg = d.pageDeep;
  // Solid, not see-through: on Android the card shadow showed through as a square inside the card (owner, 10 Nov
  // 2026, same fix as Orders). Exact colour of 74% white over the page, so the look is unchanged.
  const cardBg = isDark ? d.card : d.pageDeep === '#ECF5EF' ? '#FAFCFB' : '#FDFAFB';
  const lift = isDark
    ? { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 3 }
    : { shadowColor: d.dk, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 3 };
  const txt = colors.text;
  const txtSec = colors.textSecondary;
  const border = isDark ? d.edge : 'rgba(255,255,255,0.95)';
  const goldColor = d.acc;
  const rewardGold = isDark ? COLORS.gold : colors.gold;
  // Text / icons on an accent fill (white on maroon, deep green on the dark-mode veg green) and the soft hairline.
  const onAcc = d.onAcc;
  const hair = isDark ? d.edge : d.line;
  const tileBg = isDark ? 'rgba(255,255,255,0.04)' : mixHex(d.page, d.soft, 0.5);
  // Allergen red that stays readable on white (light) and on the dark cards.
  const allergyInk = isDark ? '#F87171' : '#B91C1C';
  const allergyTint = isDark ? 'rgba(248,113,113,0.14)' : '#FEF2F2';

  const mountedRef = useRef(true);
  const suggestTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (suggestTimeout.current) clearTimeout(suggestTimeout.current);
    };
  }, []);

  // Feature states
  const [refreshing, setRefreshing] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);

  // Edit fields
  const [editName, setEditName] = useState('');
  // Inline validation: a field shows its message once it was left (touched) or after a Save attempt.
  const [touched, setTouched] = useState<Partial<Record<EditField, boolean>>>({});
  const [triedSave, setTriedSave] = useState(false);
  const [focusField, setFocusField] = useState<EditField | 'about' | 'address' | null>(null);
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAbout, setEditAbout] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editHostelBlock, setEditHostelBlock] = useState('');
  const [editRoom, setEditRoom] = useState('');
  // Hostel blocks from the campus directory (only loaded while the editor is open)
  const hostelCampuses = useCampusHostelBlocks(isEditing);
  // Only the student's own college's hostels (3 Nov 2026: every college's list was merged into one row, so an SRM AP
  // student saw VIT's blocks too). No college picked yet: no chips, the block is typed.
  const myCollege = useCollege();
  const myHostelCampuses = myCollege ? hostelCampuses.filter((c) => c.code.toLowerCase() === myCollege) : [];
  // The college's city from the campus directory (SRM AP / VIT-AP: Amaravathi): fills an empty City field.
  const campusCity = myHostelCampuses.find((c) => c.city)?.city || '';
  useEffect(() => {
    if (isEditing && campusCity && !editCity.trim()) setEditCity(campusCity);
    // only when the editor opens or the campus list arrives, never while the student types
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, campusCity]);
  const [editProfileImage, setEditProfileImage] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const savingRef = useRef(false);

  // Phone change verification (OTP to the NEW number)
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  // Firebase phone auth first (free), Zenvy SMS only as the fallback — same as login.
  const phoneOtp = usePhoneOtp('change_phone');
  const sendingOtp = phoneOtp.sending;
  const resendIn = phoneOtp.countdown;

  // Email change verification: a code to the NEW address (POST /api/users/profile/email-code), sent with the save.
  const [emailCodeSent, setEmailCodeSent] = useState(false);
  const [emailCode, setEmailCode] = useState('');
  const [sendingEmailCode, setSendingEmailCode] = useState(false);
  const [emailResendIn, setEmailResendIn] = useState(0);
  useEffect(() => {
    if (emailResendIn <= 0) return;
    const t = setTimeout(() => setEmailResendIn((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(t);
  }, [emailResendIn]);

  // Location suggestions
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Dietary (menu filter, kept on this device by DietaryContext)
  const { dietPrefs: globalDietPrefs, updateDietPrefs } = useDietary();
  const dietPrefs: DietPrefs = globalDietPrefs || { mode: 'all', nuts: false, dairy: false, gluten: false, custom: [] };
  const [customAllergy, setCustomAllergy] = useState('');

  // Dashboard & stats
  const [spendStats, setSpendStats] = useState<any>(null);
  const [statsState, setStatsState] = useState<StatsState>('loading');
  const [coupons, setCoupons] = useState<any[]>([]);
  // Spin & deals (owner, 25 Nov 2026: moved here from the Groceries tab): spins ready and progress to the next one
  // (GET /api/rewards/spin-progress; every 5 delivered orders of any kind = 1 free spin).
  const [spinProg, setSpinProg] = useState<SpinProgress | null>(null);
  const [giftPhone, setGiftPhone] = useState('');
  const [pushOn, setPushOn] = useState(false);
  const [pushPrefs, setPushPrefs] = useState<PushPrefs>(DEFAULT_PUSH_PREFS);
  const pushPrefsRef = useRef<PushPrefs>(DEFAULT_PUSH_PREFS);
  const [soundsOn, setSoundsOn] = useState(getSoundsEnabled());
  const [sendingGift, setSendingGift] = useState(false);
  const giftRef = useRef(false);
  // One Idempotency-Key per gift (recipient + amount), kept across retries until the server answers,
  // so a timed-out request that did debit the wallet is not charged again on retry.
  const giftKeyRef = useRef<{ sig: string; key: string } | null>(null);

  const initials = (user?.name || 'ZU').trim().substring(0, 2).toUpperCase() || 'ZU';
  const completedOrders = Number(user?.completedOrders) || 0;
  const streak = Number(user?.streakCount) || 0;
  // Next order badge comes from the server (BadgeService), so the app never drifts from the real rules.
  const badgeInfoLoaded = !!user && Object.prototype.hasOwnProperty.call(user, 'nextBadge');
  const nextMilestone: { name: string; threshold: number } | null = badgeInfoLoaded ? ((user as any).nextBadge || null) : null;
  const prevThreshold = Number((user as any)?.previousBadgeThreshold) || 0;
  const allBadgesUnlocked = badgeInfoLoaded && !nextMilestone;
  const milestonePct = nextMilestone
    ? Math.min(100, Math.max(0, Math.round(((completedOrders - prevThreshold) / Math.max(1, nextMilestone.threshold - prevThreshold)) * 100)))
    : allBadgesUnlocked ? 100 : 0;

  const fetchData = useCallback(async (mode: 'focus' | 'pull' = 'focus') => {
    if (mode === 'pull') setRefreshing(true);
    const tokenAtStart = await getToken();
    const [profileRes, statsRes, couponsRes, spinRes] = await Promise.allSettled([
      apiFetch(ENDPOINTS.profile),
      apiFetch(`${API_URL}/api/orders/stats`),
      apiFetch(`${API_URL}/api/rewards/coupons`),
      fetchSpinProgress(),
    ]);
    if (mountedRef.current && spinRes.status === 'fulfilled' && spinRes.value) setSpinProg(spinRes.value);
    if (!mountedRef.current) return;

    try {
      if (profileRes.status === 'fulfilled' && profileRes.value.ok) {
        const data = await profileRes.value.json();
        // Signed out (or switched account) while this was loading: don't bring the old profile back.
        const sameSession = !!tokenAtStart && (await getToken()) === tokenAtStart;
        if (mountedRef.current && sameSession && data && typeof data === 'object') setUser(data);
      }
    } catch (e) {
      console.warn('[Profile] profile sync failed:', e);
    }

    try {
      if (statsRes.status === 'fulfilled' && statsRes.value.ok) {
        const data = await statsRes.value.json();
        if (mountedRef.current) {
          setSpendStats(data);
          setStatsState('ready');
        }
      } else if (mountedRef.current) {
        setStatsState((prev) => (prev === 'ready' ? 'ready' : 'error'));
      }
    } catch (e) {
      if (mountedRef.current) setStatsState((prev) => (prev === 'ready' ? 'ready' : 'error'));
    }

    try {
      if (couponsRes.status === 'fulfilled' && couponsRes.value.ok) {
        const data = await couponsRes.value.json();
        if (mountedRef.current && Array.isArray(data)) setCoupons(data);
      }
    } catch (e) {
      console.warn('[Profile] coupons failed:', e);
    }

    if (mountedRef.current) setRefreshing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tab switches re-focus Profile constantly: refetch the three cards at most every 20 s
  // (pull-to-refresh always refetches; a different account always refetches).
  const lastProfileLoad = useRef<{ user: string; at: number }>({ user: '', at: 0 });
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      const now = Date.now();
      if (lastProfileLoad.current.user === String(userId) && now - lastProfileLoad.current.at < 20000) return;
      lastProfileLoad.current = { user: String(userId), at: now };
      fetchData('focus');
    }, [userId, fetchData])
  );

  // Push categories (kept on this phone, sent with the token) and the App sounds switch.
  useEffect(() => {
    loadPushPrefs().then((p) => {
      pushPrefsRef.current = p;
      if (mountedRef.current) setPushPrefs(p);
    });
    return onSoundSettingChange((on) => { if (mountedRef.current) setSoundsOn(on); });
  }, []);

  const togglePushCategory = (key: PushCategory, value: boolean) => {
    const next = { ...pushPrefsRef.current, [key]: value };
    pushPrefsRef.current = next;
    setPushPrefs(next);
    savePushPrefs(next).then(() => {
      // Tell the server (it skips muted categories). Silent: never prompts for permission here.
      if (pushOn) handleEnablePush(true);
    });
  };

  // Register this device for push once per signed-in user (silent: never prompts here)
  useEffect(() => {
    if (userId) handleEnablePush(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const saveDietMode = (mode: DietPrefs['mode']) => {
    Haptics.selectionAsync().catch(() => {});
    updateDietPrefs({ ...dietPrefs, mode });
    // Also saved on the account, so a new phone starts with the same filter.
    if (user) {
      apiFetch(`${API_URL}/api/users/profile`, {
        method: 'PUT',
        body: JSON.stringify({ dietaryPreference: DIET_TO_SERVER[mode] || 'None' }),
      }).catch(() => {});
    }
  };

  // A phone that never picked a filter starts with the one saved on the account.
  const dietHydratedRef = useRef(false);
  useEffect(() => {
    if (dietHydratedRef.current || !user) return;
    dietHydratedRef.current = true;
    const fromServer = SERVER_TO_DIET[String((user as any)?.dietaryPreference || '')];
    if (!fromServer || fromServer === 'all' || dietPrefs.mode !== 'all') return;
    AsyncStorage.getItem('zenvy_diet_prefs').then((raw) => {
      if (!raw) updateDietPrefs({ ...dietPrefs, mode: fromServer });
    }).catch(() => {});
  }, [user, dietPrefs, updateDietPrefs]);

  const handleEnablePush = async (silent = false) => {
    if (Platform.OS === 'web' || !Notifications) {
      if (!silent) Alert.alert('Not supported', 'Push notifications are not available on this device.');
      return;
    }
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        if (silent) return; // Do not prompt silently
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') {
        if (!silent) Alert.alert('Notifications are off', 'Turn on notifications for ZenWe in your phone settings to get order updates.');
        return;
      }

      let fcmToken = '';
      try {
        const deviceTokenData = await Notifications.getDevicePushTokenAsync();
        fcmToken = deviceTokenData.data;
      } catch (deviceError) {
        console.warn('FCM native token failed, trying Expo fallback:', deviceError);
        let projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
        if (!projectId || projectId === 'your-eas-project-id') {
          projectId = undefined;
        }
        const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
        fcmToken = tokenData.data;
      }
      if (!fcmToken) throw new Error('No push token');

      const pushPrefsNow = await loadPushPrefs();
      const res = await apiFetch(`${API_URL}/api/users/fcm-token`, {
        method: 'POST',
        body: JSON.stringify({ fcmToken, appVersion: APP_VERSION, platform: Platform.OS, pushPrefs: pushPrefsNow }),
      });

      if (res.ok) {
        AsyncStorage.setItem('zenvy_push_token', fcmToken).catch(() => {});
        if (mountedRef.current) setPushOn(true);
        if (!silent && mountedRef.current) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          Alert.alert('Notifications are on', "We'll notify you about your orders on this phone.");
        }
      } else if (!silent && mountedRef.current) {
        const errData = await res.json().catch(() => ({}));
        Alert.alert("Couldn't turn on notifications", errData.message || 'Please try again in a moment.');
      }
    } catch (err: any) {
      console.warn('Push registration error:', err);
      if (!silent && mountedRef.current) Alert.alert("Couldn't turn on notifications", 'Please try again in a moment.');
    }
  };

  // ── Profile editor ──
  const openEditor = () => {
    setEditName(user?.name || '');
    setEditPhone(user?.phone || '');
    setEditEmail(user?.email || '');
    setEditAbout((user?.about || '').slice(0, BIO_MAX));
    setEditAddress(user?.address || '');
    setEditCity(user?.city || '');
    setEditHostelBlock(cleanBlock((user as any)?.hostelBlock));
    setEditRoom(cleanRoom((user as any)?.roomNumber));
    setEditProfileImage(user?.profileImage || null);
    setTouched({});
    setTriedSave(false);
    setFocusField(null);
    setOtpSent(false);
    setOtpCode('');
    setEmailCodeSent(false);
    setEmailCode('');
    setSuggestions([]);
    setShowSuggestions(false);
    setIsEditing(true);
  };

  const closeEditor = () => {
    if (savingRef.current) return;
    if (suggestTimeout.current) clearTimeout(suggestTimeout.current);
    setIsEditing(false);
    setOtpSent(false);
    setOtpCode('');
    phoneOtp.reset();
    setEmailCodeSent(false);
    setEmailCode('');
    setShowSuggestions(false);
  };

  const fetchAddressSuggestions = (query: string) => {
    if (suggestTimeout.current) clearTimeout(suggestTimeout.current);
    if (query.length < 3) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    suggestTimeout.current = setTimeout(async () => {
      try {
        // Signed in (apiFetch adds the session): the server serves address search to signed-in students only.
        const res = await apiFetch(
          `${API_URL}/api/system/nominatim-proxy?type=search&format=json&q=${encodeURIComponent(query)}&countrycodes=in&addressdetails=1&limit=5`
        );
        const results = res.ok ? await res.json() : [];
        if (!mountedRef.current) return;
        setSuggestions(Array.isArray(results) ? results : []);
        setShowSuggestions(Array.isArray(results) && results.length > 0);
      } catch (err) {
        if (mountedRef.current) setSuggestions([]);
      }
    }, 400);
  };

  const handleSelectSuggestion = (item: any) => {
    const addr = item.address || {};
    const parts = [item.name, addr.road || addr.neighbourhood, addr.suburb || addr.village, addr.state_district].filter(Boolean);
    const city = addr.city || addr.town || addr.county || addr.state_district || '';
    setEditAddress((parts.join(', ') || item.display_name || '').slice(0, 200));
    if (city) setEditCity(String(city).slice(0, 60));
    setSuggestions([]);
    setShowSuggestions(false);
  };

  // Same pipeline as Campus: compress to 640 px JPEG, upload to Zenvy media, store the short https link.
  const handleUploadLocalImage = async () => {
    if (uploadingImage) return;
    try {
      setUploadingImage(true);
      const up = await pickAndUploadImage('avatar', { allowsEditing: true, aspect: [1, 1], maxEdge: 640 });
      if (up && mountedRef.current) setEditProfileImage(up.absoluteUrl);
    } catch (err) {
      if (mountedRef.current) alertUploadError(err, handleUploadLocalImage, "Photo didn't upload");
    } finally {
      if (mountedRef.current) setUploadingImage(false);
    }
  };

  const normalizedEditPhone = digitsOnly(editPhone);
  const phoneChanged = !!normalizedEditPhone && normalizedEditPhone !== digitsOnly(user?.phone || '');

  const sendPhoneOtp = async () => {
    if (sendingOtp || resendIn > 0) return;
    if (!PHONE_RE.test(normalizedEditPhone)) {
      Alert.alert('Check your number', 'Enter a valid 10-digit Indian mobile number.');
      return;
    }
    const r = await phoneOtp.send(normalizedEditPhone);
    if (!mountedRef.current) return;
    if (r.ok) {
      setOtpSent(true);
      setOtpCode('');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      Alert.alert("Couldn't send the OTP", r.message || 'Please try again in a minute.');
    }
  };

  const normalizedEditEmail = editEmail.trim().toLowerCase();
  const emailChanged = !!normalizedEditEmail && normalizedEditEmail !== String(user?.email || '').trim().toLowerCase();

  const sendEmailCode = async () => {
    if (sendingEmailCode || emailResendIn > 0) return;
    if (!EMAIL_RE.test(normalizedEditEmail)) {
      Alert.alert('Check your email', "That email address doesn't look right.");
      return;
    }
    setSendingEmailCode(true);
    try {
      const res = await apiFetch(`${API_URL}/api/users/profile/email-code`, {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEditEmail }),
      });
      const data = await res.json().catch(() => ({} as any));
      if (!mountedRef.current) return;
      if (res.ok) {
        setEmailCodeSent(true);
        setEmailCode('');
        setEmailResendIn(Number(data?.resendAfter) > 0 ? Number(data.resendAfter) : 60);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      } else {
        if (Number(data?.retryAfter) > 0 && data?.code === 'OTP_COOLDOWN') setEmailResendIn(Math.min(Number(data.retryAfter), 120));
        Alert.alert("Couldn't send the code", data?.message || 'Please try again in a minute.');
      }
    } catch {
      if (mountedRef.current) Alert.alert("Couldn't send the code", 'Check your connection and try again.');
    } finally {
      if (mountedRef.current) setSendingEmailCode(false);
    }
  };

  const fieldErrors: Partial<Record<EditField, string>> = (() => {
    const e: Partial<Record<EditField, string>> = {};
    const n = editName.trim().replace(/\s+/g, ' ');
    if (n.length < 2) e.name = 'Enter your name (at least 2 letters).';
    else if (!NAME_RE.test(n)) e.name = 'Use letters only (spaces, . \' - are fine).';
    if (!normalizedEditPhone) e.phone = 'Enter your mobile number.';
    else if (normalizedEditPhone.length < 10) e.phone = `${10 - normalizedEditPhone.length} more digit${normalizedEditPhone.length === 9 ? '' : 's'} needed.`;
    else if (!PHONE_RE.test(normalizedEditPhone)) e.phone = 'Indian mobile numbers start with 6, 7, 8 or 9.';
    if (normalizedEditEmail && !EMAIL_RE.test(normalizedEditEmail)) e.email = 'Check the email, like name@gmail.com.';
    if (editProfileImage && !/^(https?:\/\/|data:image\/)/i.test(editProfileImage)) e.photo = 'Paste a full link starting with https://';
    const room = editRoom.trim();
    if (room && !ROOM_RE.test(room)) e.room = 'Use letters, numbers or - only (e.g. 304, B-214).';
    if (room && !editHostelBlock.trim()) e.block = 'Add your hostel block for this room.';
    const city = editCity.trim();
    if (city && !CITY_RE.test(city)) e.city = 'Use letters only.';
    const addr = editAddress.trim();
    if (addr && (addr.length < 5 || !/\p{L}/u.test(addr))) e.address = 'Add a little more, like the street or a landmark.';
    return e;
  })();
  const showErr = (f: EditField) => (triedSave || touched[f] ? fieldErrors[f] : undefined);
  const touch = (f: EditField) => setTouched((prev) => (prev[f] ? prev : { ...prev, [f]: true }));

  const handleUpdateProfile = async () => {
    if (savingRef.current) return;
    const name = editName.trim().replace(/\s+/g, ' ');
    const email = normalizedEditEmail;
    if (Object.keys(fieldErrors).length) {
      setTriedSave(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return;
    }
    if (phoneChanged) {
      if (!otpSent) {
        sendPhoneOtp();
        return;
      }
      // In Firebase mode Android may have verified the number in the background (no code typed).
      if (phoneOtp.mode !== 'firebase' && !/^\d{6}$/.test(otpCode)) {
        Alert.alert('Enter the OTP', `Type the 6-digit OTP we sent to +91 ${normalizedEditPhone}.`);
        return;
      }
    }
    // A new (or first) email is saved only with the code we email to it.
    if (emailChanged) {
      if (!emailCodeSent) {
        sendEmailCode();
        return;
      }
      if (!/^\d{6}$/.test(emailCode)) {
        Alert.alert('Enter the email code', `Type the 6-digit code we emailed to ${email}.`);
        return;
      }
    }

    const body: any = {
      name,
      phone: normalizedEditPhone,
      email,
      about: editAbout.trim().slice(0, BIO_MAX),
      address: editAddress.trim().slice(0, 200),
      city: editCity.trim().slice(0, 60),
      hostelBlock: cleanBlock(editHostelBlock),
      roomNumber: cleanRoom(editRoom),
      profileImage: editProfileImage || null,
      ...(emailChanged ? { emailOtp: emailCode } : {}),
    };

    savingRef.current = true;
    setSavingProfile(true);
    try {
      let proof: PhoneProof | null = null;
      if (phoneChanged) {
        try {
          proof = await phoneOtp.getProof(otpCode);
        } catch (e: any) {
          if (mountedRef.current) Alert.alert("Couldn't verify the OTP", e?.message || 'Please try again.');
          return;
        }
      }
      const response = await apiFetch(`${API_URL}/api/users/profile`, {
        method: 'PUT',
        body: JSON.stringify(proof ? { ...body, ...proof } : body),
      });
      const data = await response.json().catch(() => ({} as any));
      if (!mountedRef.current) return;
      if (response.ok) {
        // Never replace the account with the bare form body (it has no _id, wallet, badges…).
        setUser(data && typeof data === 'object' && Object.keys(data).length ? data : { ...user, ...body });
        savingRef.current = false;
        closeEditor();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert('Profile updated', 'Your changes are saved.');
      } else {
        if (emailChanged && ['OTP_EXPIRED', 'OTP_LOCKED', 'EMAIL_VERIFICATION_REQUIRED'].includes(data?.code)) {
          setEmailCodeSent(false);
          setEmailCode('');
        }
        if (data?.code === 'OTP_EXPIRED' || data?.code === 'OTP_LOCKED') {
          setOtpSent(false);
          setOtpCode('');
          phoneOtp.reset();
        }
        if (phoneChanged) phoneOtp.allowAutoRetry();
        Alert.alert("Couldn't save", data?.message || 'Please check your details and try again.');
      }
    } catch (e: any) {
      if (mountedRef.current) Alert.alert("Couldn't save", 'Check your connection and try again.');
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSavingProfile(false);
    }
  };

  // ── Gifting (Elite perk) ──
  const sendGift = async (amt: number, phone: string) => {
    if (giftRef.current) return;
    giftRef.current = true;
    setSendingGift(true);
    const sig = `${phone}:${amt}`;
    if (!giftKeyRef.current || giftKeyRef.current.sig !== sig) {
      giftKeyRef.current = { sig, key: newIdempotencyKey() };
    }
    const idemKey = giftKeyRef.current.key;
    try {
      const res = await apiFetch(`${API_URL}/api/features/gift`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: JSON.stringify({ recipientPhone: phone, amount: amt, idempotencyKey: idemKey }),
      });
      const data = await res.json().catch(() => ({} as any));
      // The server answered: this attempt is settled (a 409 means the same key is still in flight).
      if (res.status !== 409 && giftKeyRef.current?.key === idemKey) giftKeyRef.current = null;
      if (!mountedRef.current) return;
      if (res.ok) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert('Gift sent 🎁', data.message || `₹${amt} is on its way to your friend.`);
        setGiftPhone('');
        fetchData('focus');
      } else {
        Alert.alert('Couldn’t send the gift', data.message || 'Please try again.');
      }
    } catch {
      if (mountedRef.current) {
        // The request may have reached the server before the connection dropped; never claim it failed.
        Alert.alert(
          'Couldn’t confirm the gift',
          'We couldn’t confirm whether your gift went through. Check your Wallet balance before trying again.'
        );
        fetchData('focus');
      }
    } finally {
      giftRef.current = false;
      if (mountedRef.current) setSendingGift(false);
    }
  };

  const handleSendGift = (amt: number) => {
    if (giftRef.current) return;
    const phone = digitsOnly(giftPhone);
    if (!PHONE_RE.test(phone)) {
      Alert.alert('Check the number', "Enter your friend's 10-digit mobile number.");
      return;
    }
    if (phone === digitsOnly(user?.phone || '')) {
      Alert.alert('That’s you!', 'Enter a friend’s number to send a gift.');
      return;
    }
    Alert.alert('Send this gift?', `₹${amt} from your ZenWe Wallet to +91 ${phone}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: `Send ₹${amt}`, onPress: () => sendGift(amt, phone) },
    ]);
  };

  const copyText = (value: string, title: string, message?: string) => {
    Clipboard.setString(value);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    Alert.alert(title, message ?? value);
  };

  if (!user) {
    return (
      <View style={[s.container, { paddingTop: topPad, backgroundColor: bg }]}>
        <AmbientBackground />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
          {/* Back, as when signed in: Profile has no tab of its own, it opens from the avatar on Home (3 Nov 2026).
              Same light diet band as the signed-in header, so the two states look like one screen. */}
          <View style={[s.topBand, { marginTop: -topPad, paddingTop: topPad + 8, backgroundColor: d.top }]}>
            <TabBackButton />
            <Text style={[s.topBandTitle, { color: d.dk }]} accessibilityRole="header">Profile</Text>
          </View>
          <View style={[s.guestCard, { backgroundColor: cardBg, borderColor: border }, lift]}>
            <View style={[s.guestIconWell, { backgroundColor: d.soft }]}>
              <Ionicons name="person-circle-outline" size={40} color={goldColor} />
            </View>
            <Text style={[s.guestTitle, { color: txt }]}>Sign in to see your profile</Text>
            <Text style={[s.guestText, { color: txtSec }]}>
              Your orders, wallet, coupons and rewards live here, along with your hostel room for delivery.
            </Text>
            <PressScale
              style={[s.guestBtn, { backgroundColor: goldColor }]}
              onPress={() => router.push('/login' as any)}
              accessibilityRole="button"
              accessibilityLabel="Sign in or sign up"
              haptic
            >
              <Ionicons name="log-in-outline" size={18} color={onAcc} />
              <Text style={[s.guestBtnText, { color: onAcc }]}>Sign in or sign up</Text>
            </PressScale>
          </View>
          {/* Guests can still switch the theme and sounds, read the policies and see About */}
          <ProfileSettingsSection
            signedIn={false}
            soundsOn={soundsOn}
            onSoundsChange={(v) => { setSoundsOn(v); setSoundsEnabled(v); }}
            onOpenHelp={() => router.push('/help' as any)}
            onOpenAbout={() => router.push('/about' as any)}
          />
        </ScrollView>
      </View>
    );
  }

  const friendCode: string | null = user?.friendCode || null;
  const referralCode: string | null = user?.referralCode || null;
  const monthlySpend: any[] = Array.isArray(spendStats?.monthlySpend) ? spendStats.monthlySpend : [];
  const topItems: any[] = Array.isArray(spendStats?.topItems) ? spendStats.topItems : [];
  const hasSpend = monthlySpend.some((m) => Number(m?.total) > 0) || topItems.length > 0;
  const favRestaurant = spendStats?.favoriteRestaurant && spendStats.favoriteRestaurant !== 'N/A' ? spendStats.favoriteRestaurant : '—';
  const isDataUriImage = typeof editProfileImage === 'string' && editProfileImage.startsWith('data:');
  const inputBg = isDark ? 'rgba(255,255,255,0.05)' : '#FAFBFC';
  const inputBorder = isDark ? colors.border : '#D3D8E0';
  // One look for every field: accent border while typing, red border + message when it needs a fix.
  const fieldStyle = (f: EditField | 'about' | 'address', extra?: any) => {
    const err = f === 'about' ? undefined : showErr(f as EditField);
    const on = focusField === f;
    return [s.modalInput, { color: txt, backgroundColor: on && !isDark ? d.soft : inputBg, borderColor: err ? '#DC2626' : on ? goldColor : inputBorder, borderWidth: err || on ? 1.6 : 1 }, extra];
  };
  const errText = (f: EditField) => {
    const m = showErr(f);
    return m ? <Text style={s.fieldError} accessibilityLiveRegion="polite">{m}</Text> : null;
  };
  // ZenWe section title: 4px brand accent bar, dark ink on the light page, optional link on the right.
  const sectionTitle = (label: string, right?: { text: string; onPress: () => void; a11y?: string }) => (
    <View style={s.sectionHeader}>
      <View style={[s.sectionBar, { backgroundColor: goldColor }]} />
      <Text style={[s.sectionTitleText, { color: isDark ? txt : d.dk }]} accessibilityRole="header">{label}</Text>
      {right ? (
        <TouchableOpacity onPress={right.onPress} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="link" accessibilityLabel={right.a11y || right.text} style={s.sectionLink}>
          <Text style={[s.sectionAddBtn, { color: goldColor }]}>{right.text}</Text>
          <Ionicons name="chevron-forward" size={13} color={goldColor} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
  const addCustomAllergy = () => {
    const v = customAllergy.trim().replace(/\s+/g, ' ');
    if (!v) return;
    const existing = dietPrefs.custom || [];
    if (!existing.some((c) => String(c).toLowerCase() === v.toLowerCase())) {
      Haptics.selectionAsync().catch(() => {});
      updateDietPrefs({ ...dietPrefs, custom: [...existing, v] });
    }
    setCustomAllergy('');
  };
  const hostelLine = formatHostel(user);
  const sixMonthTotal = monthlySpend.reduce((sum, m) => sum + (Number(m?.total) || 0), 0);
  const avgOrder = Number(spendStats?.avgOrderValue);

  return (
    <View style={[s.container, { paddingTop: 0, backgroundColor: bg }]}>
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchData('pull')}
            tintColor={goldColor}
            colors={[goldColor]}
          />
        }
      >
        {/* Back (goes to the previous screen, or Home), on the light diet band */}
        <View style={[s.topBand, { paddingTop: topPad + 8, backgroundColor: d.top }]}>
          <TabBackButton />
          <Text style={[s.topBandTitle, { color: d.dk }]} accessibilityRole="header">Profile</Text>
          <TouchableOpacity
            onPress={openEditor}
            style={[s.topBandAction, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF' }]}
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Ionicons name="create-outline" size={16} color={d.dk} />
            <Text style={[s.topBandActionText, { color: d.dk }]}>Edit</Text>
          </TouchableOpacity>
        </View>

        {/* Profile Card */}
        <StaggeredSection delay={100} direction="down">
          <View style={[s.profileCard, { backgroundColor: cardBg, borderColor: border }, lift]}>

            {/* Top row: Avatar + Zenvy Badge / Streak */}
            <View style={s.profileCardHeader}>
              <TouchableOpacity onPress={openEditor} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Edit profile photo" accessibilityHint="Opens your profile details">
                <View style={s.avatarOuterRing}>
                  <LinearGradient
                    colors={[d.acc, d.soft, d.acc]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={s.avatarRingGradient}
                  >
                    <View style={[s.avatar, { backgroundColor: isDark ? '#141416' : '#FFF' }]}>
                      <Avatar
                        uri={user?.profileImage}
                        style={s.avatarImg}
                        fallback={<Text style={[s.avatarText, { color: goldColor }]}>{initials}</Text>}
                      />
                    </View>
                  </LinearGradient>
                  {streak > 0 ? (
                    <View style={[s.streakBadge, { borderColor: cardBg, backgroundColor: goldColor }]} accessibilityLabel={`${streak}-day streak`}>
                      <Ionicons name="flame" size={11} color={onAcc} />
                      <Text style={[s.streakBadgeText, { color: onAcc }]}>{streak}</Text>
                    </View>
                  ) : null}
                  {/* Small pencil chip: says "tap to edit" without words */}
                  <View style={[s.avatarEditChip, { backgroundColor: cardBg, borderColor: hair }]}>
                    <Ionicons name="camera-outline" size={13} color={goldColor} />
                  </View>
                </View>
              </TouchableOpacity>

              <View style={s.headerBadges}>
                {/* Only Elite members get the gold pill (the name line already says "ZenWe member") */}
                {!!user?.isElite && (
                  <View style={[s.zenvyBadge, { backgroundColor: rewardGold }]} accessibilityLabel="ZenWe Elite member">
                    <Ionicons name="star" size={12} color="#3A2600" />
                    <Text style={s.zenvyBadgeText}>Elite</Text>
                  </View>
                )}

                <TouchableOpacity
                  style={[s.streakCapsule, { borderColor: hair, backgroundColor: streak > 0 ? d.soft : tileBg }]}
                  onPress={() => router.push('/rewards')}
                  accessibilityRole="button"
                  accessibilityLabel={streak > 0 ? `${streak}-day order streak. Open rewards` : 'Start an order streak. Open rewards'}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <Ionicons name={streak > 0 ? 'flame' : 'flame-outline'} size={13} color={streak > 0 ? goldColor : txtSec} />
                  <Text style={[s.streakCapsuleText, { color: streak > 0 ? goldColor : txt }]}>{streak > 0 ? `${streak}-day streak` : 'Start a streak'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Name & tier */}
            <Text style={[s.name, { color: txt }]} numberOfLines={2}>{user?.name || 'ZenWe member'}</Text>
            <Text style={[s.tierText, { color: goldColor }]}>
              {user?.isElite ? 'Elite member' : 'ZenWe member'}
              {user?.createdAt && !Number.isNaN(new Date(user.createdAt).getTime()) ? ` · since ${new Date(user.createdAt).getFullYear()}` : ''}
            </Text>

            {friendCode ? (
              <TouchableOpacity
                style={[s.barcodeBtn, { backgroundColor: tileBg, borderColor: hair }]}
                onPress={() => copyText(friendCode, 'Friend code copied')}
                accessibilityRole="button"
                accessibilityLabel={`Friend code ${friendCode}. Copy`}
              >
                <Ionicons name="people-outline" size={13} color={txtSec} />
                <Text style={[s.barcodeText, { color: txtSec }]}>Friend code</Text>
                <Text style={[s.barcodeCode, { color: txt }]}>{friendCode}</Text>
                <Ionicons name="copy-outline" size={13} color={goldColor} />
              </TouchableOpacity>
            ) : null}

            {/* Saved hostel block & room (used at checkout), else the delivery address */}
            <TouchableOpacity
              style={[s.primaryAddressBox, { backgroundColor: hostelLine || user?.address ? tileBg : d.soft, borderColor: hostelLine || user?.address ? hair : goldColor, borderStyle: hostelLine || user?.address ? 'solid' : 'dashed' }]}
              onPress={openEditor}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`Delivery to: ${hostelLine || user?.address || 'not set'}. Edit`}
            >
              <View style={[s.addrIconWell, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF' }]}>
                <Ionicons name={hostelLine ? 'business-outline' : 'location-outline'} size={15} color={goldColor} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.addrKicker, { color: txtSec }]}>Delivering to</Text>
                <Text style={[s.primaryAddressText, { color: hostelLine || user?.address ? txt : goldColor }]} numberOfLines={1}>
                  {hostelLine || user?.address || 'Add your hostel block and room'}
                </Text>
              </View>
              <View style={[s.editPill, { borderColor: goldColor }]}>
                <Ionicons name="pencil" size={11} color={goldColor} />
                <Text style={[s.editAddrText, { color: goldColor }]}>{hostelLine || user?.address ? 'Edit' : 'Add'}</Text>
              </View>
            </TouchableOpacity>

            {/* Bio and contact */}
            <View style={s.infoBlock}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={openEditor}
                style={[s.infoTile, { backgroundColor: tileBg, borderColor: hair }]}
                accessibilityRole="button"
                accessibilityLabel={user?.about ? `About me: ${user.about}. Edit` : 'Add a short bio'}
              >
                <View style={s.infoLabelRow}>
                  <Ionicons name="chatbubble-ellipses-outline" size={13} color={goldColor} />
                  <Text style={[s.infoLabel, { color: goldColor }]}>About me</Text>
                </View>
                <Text style={[s.infoValue, { color: user?.about ? txt : txtSec, fontWeight: user?.about ? '500' : '600', fontStyle: user?.about ? 'normal' : 'italic' }]} numberOfLines={4}>
                  {user?.about || 'Add a line about you, like your course or year.'}
                </Text>
              </TouchableOpacity>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={openEditor}
                  style={[s.infoTile, { flex: 1, backgroundColor: tileBg, borderColor: hair }]}
                  accessibilityRole="button"
                  accessibilityLabel={user?.phone ? `Mobile +91 ${user.phone}. Edit` : 'Add your mobile number'}
                >
                  <View style={s.infoLabelRow}>
                    <Ionicons name="call-outline" size={13} color={txtSec} />
                    <Text style={[s.infoLabel, { color: txtSec }]}>Mobile</Text>
                  </View>
                  <Text style={[s.infoValueStrong, { color: user?.phone ? txt : goldColor }]} numberOfLines={1}>
                    {user?.phone ? `+91 ${user.phone}` : 'Add number'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={openEditor}
                  style={[s.infoTile, { flex: 1, backgroundColor: tileBg, borderColor: hair }]}
                  accessibilityRole="button"
                  accessibilityLabel={user?.email ? `Email ${user.email}. Edit` : 'Add your email'}
                >
                  <View style={s.infoLabelRow}>
                    <Ionicons name="mail-outline" size={13} color={txtSec} />
                    <Text style={[s.infoLabel, { color: txtSec }]}>Email</Text>
                  </View>
                  <Text style={[s.infoValueStrong, { color: user?.email ? txt : goldColor }]} numberOfLines={1} ellipsizeMode="middle">
                    {user?.email || 'Add email'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Stats */}
            <View style={[s.telemetryContainer, { backgroundColor: tileBg, borderColor: hair }]}>
              <View style={s.telemetryGrid}>
                <View style={s.telemetryItem} accessible accessibilityLabel={`${plural(completedOrders, 'order')} delivered`}>
                  <Text style={[s.telemetryLabel, { color: txtSec }]}>Delivered</Text>
                  <Text style={[s.telemetryVal, { color: txt }]}>{formatCount(completedOrders)}</Text>
                </View>
                <View style={[s.telemetryItem, s.telemetryBorder, { borderColor: hair }]} accessible accessibilityLabel={`${formatCount(user?.zenPoints)} ZenWe Points`}>
                  <Text style={[s.telemetryLabel, { color: txtSec }]}>ZenWe Points</Text>
                  <Text style={[s.telemetryVal, { color: rewardGold }]}>{formatCount(user?.zenPoints)}</Text>
                </View>
                <TouchableOpacity
                  style={s.telemetryItem}
                  onPress={() => router.push('/wallet-history' as any)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={`Wallet balance ${formatINR(user?.walletBalance)}. Open wallet history`}
                >
                  <Text style={[s.telemetryLabel, { color: txtSec }]}>Wallet</Text>
                  <Text style={[s.telemetryVal, { color: goldColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                    {formatINR(user?.walletBalance)}
                  </Text>
                  <View style={s.historyLink}>
                    <Text style={[s.historyLinkText, { color: goldColor }]}>History</Text>
                    <Ionicons name="chevron-forward" size={11} color={goldColor} />
                  </View>
                </TouchableOpacity>
              </View>

              <View style={[s.progressContainer, { borderColor: hair }]}>
                <View style={s.progressLabels}>
                  <Text style={[s.progressTitle, { color: txtSec }]} numberOfLines={1}>{nextMilestone ? `Next badge: ${nextMilestone.name}` : allBadgesUnlocked ? 'All order badges earned' : 'Order badges'}</Text>
                  <Text style={[s.progressVal, { color: rewardGold }]}>
                    {nextMilestone ? `${completedOrders} / ${nextMilestone.threshold}` : allBadgesUnlocked ? 'Done' : `${completedOrders}`}
                  </Text>
                </View>
                {/* Animated fill (respects reduce motion inside ProgressBar) */}
                <ProgressBar progress={milestonePct / 100} color={rewardGold} track={d.track} height={6} />
                {nextMilestone && nextMilestone.threshold > completedOrders ? (
                  <Text style={[s.progressHint, { color: txtSec }]}>
                    {plural(nextMilestone.threshold - completedOrders, 'more delivered order')} to go
                  </Text>
                ) : null}
              </View>
            </View>

          </View>
        </StaggeredSection>

        {/* Dietary preferences */}
        <StaggeredSection delay={180} direction="up">
          {sectionTitle('Food preference')}
          <View style={[s.dietCard, { backgroundColor: cardBg, borderColor: border }, lift]}>
            <Text style={[s.dietLabel, { color: txtSec }]}>Filters menus wherever you order</Text>
            <View style={s.dietModeGrid} accessibilityRole="radiogroup">
              {([
                { id: 'all', label: 'Everything', mark: null },
                { id: 'veg', label: 'Veg only', mark: '#15803D' },
                { id: 'egg', label: 'Eggetarian', mark: '#CA8A04' },
                { id: 'non-veg', label: 'Non-veg', mark: '#B91C1C' },
              ] as const).map((opt) => {
                const active = dietPrefs.mode === opt.id
                  || (opt.id === 'egg' && dietPrefs.mode === 'eggarian')
                  || (opt.id === 'non-veg' && dietPrefs.mode === 'nonveg');
                return (
                  <TouchableOpacity
                    key={opt.id}
                    activeOpacity={0.8}
                    style={[
                      s.dietModeBtn,
                      {
                        backgroundColor: active ? goldColor : tileBg,
                        borderColor: active ? goldColor : hair,
                      },
                    ]}
                    onPress={() => saveDietMode(opt.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active, checked: active }}
                    accessibilityLabel={opt.label}
                  >
                    {/* The familiar square food mark (veg / egg / non-veg), drawn, not an emoji */}
                    {opt.mark ? (
                      <View style={[s.foodMark, { borderColor: active ? onAcc : opt.mark }]}>
                        <View style={[s.foodMarkDot, { backgroundColor: active ? onAcc : opt.mark }]} />
                      </View>
                    ) : (
                      <Ionicons name="restaurant-outline" size={12} color={active ? onAcc : txtSec} />
                    )}
                    <Text style={[s.dietModeBtnText, { color: active ? onAcc : txt }]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={[s.divider, { backgroundColor: hair }]} />

            <Text style={[s.dietLabel, { color: txtSec }]}>Hide dishes with</Text>
            <View style={s.allergyRow}>
              {([
                { key: 'nuts', label: 'Nuts' },
                { key: 'dairy', label: 'Dairy' },
                { key: 'gluten', label: 'Gluten' },
              ] as const).map(({ key, label }) => (
                <TouchableOpacity
                  key={key}
                  activeOpacity={0.8}
                  style={[
                    s.allergyBadge,
                    {
                      backgroundColor: dietPrefs[key] ? allergyTint : tileBg,
                      borderColor: dietPrefs[key] ? allergyInk : hair,
                    },
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    updateDietPrefs({ ...dietPrefs, [key]: !dietPrefs[key] });
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: !!dietPrefs[key] }}
                  accessibilityLabel={`Hide dishes with ${label.toLowerCase()}`}
                >
                  <Ionicons name={dietPrefs[key] ? 'checkmark-circle' : 'add-circle-outline'} size={14} color={dietPrefs[key] ? allergyInk : txtSec} />
                  <Text style={[s.allergyBadgeText, { color: dietPrefs[key] ? allergyInk : txt }]}>{label}</Text>
                </TouchableOpacity>
              ))}

              {(dietPrefs.custom || []).map((a, i) => (
                <View key={`${a}-${i}`} style={[s.allergyBadge, { backgroundColor: allergyTint, borderColor: allergyInk }]}>
                  <Ionicons name="checkmark-circle" size={14} color={allergyInk} />
                  <Text style={[s.allergyBadgeText, { color: allergyInk }]} numberOfLines={1}>{a}</Text>
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      updateDietPrefs({ ...dietPrefs, custom: (dietPrefs.custom || []).filter((_, j) => j !== i) });
                    }}
                    style={{ marginLeft: 2 }}
                    hitSlop={{ top: 10, bottom: 10, left: 8, right: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${a}`}
                  >
                    <Ionicons name="close-circle" size={16} color={allergyInk} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            <View style={s.allergyInputRow}>
              <TextInput
                value={customAllergy}
                onChangeText={setCustomAllergy}
                placeholder="Other allergy (soy, shellfish…)"
                placeholderTextColor={txtSec}
                maxLength={30}
                returnKeyType="done"
                onSubmitEditing={addCustomAllergy}
                accessibilityLabel="Other allergy"
                style={[s.allergyInput, { color: txt, borderColor: customAllergy.trim() ? goldColor : hair, backgroundColor: isDark ? 'rgba(0,0,0,0.2)' : '#FFF' }]}
              />
              <TouchableOpacity
                style={[s.allergyAddBtn, { backgroundColor: goldColor }, !customAllergy.trim() && { opacity: 0.45 }]}
                onPress={addCustomAllergy}
                disabled={!customAllergy.trim()}
                accessibilityRole="button"
                accessibilityLabel="Add allergy"
                accessibilityState={{ disabled: !customAllergy.trim() }}
              >
                <Ionicons name="add" size={16} color={onAcc} />
                <Text style={[s.allergyAddBtnText, { color: onAcc }]}>Add</Text>
              </TouchableOpacity>
            </View>
            <View style={s.hintRow}>
              <Ionicons name="information-circle-outline" size={14} color={txtSec} />
              <Text style={[s.hintText, { color: txtSec }]}>Only dishes the store has marked with that allergen are hidden.</Text>
            </View>
          </View>
        </StaggeredSection>

        {/* Notifications */}
        <StaggeredSection delay={200} direction="up">
          {sectionTitle('Notifications', { text: 'Inbox', onPress: () => router.push('/notifications' as any), a11y: 'Open your notifications inbox' })}
          <TouchableOpacity
            style={[s.themeBtn, { backgroundColor: cardBg, borderColor: border }, lift]}
            onPress={() => handleEnablePush(false)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={pushOn ? 'Order updates are on for this phone' : 'Turn on order updates for this phone'}
          >
            <View style={[s.notifIconOuter, { backgroundColor: d.soft }]}>
              <Ionicons name={pushOn ? 'notifications' : 'notifications-outline'} size={18} color={goldColor} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[s.notifLabel, { color: txt }]}>Order updates on this phone</Text>
              <Text style={[s.notifDesc, { color: txtSec }]}>{pushOn ? 'On for this phone. Turn off in phone settings.' : 'Placed, accepted, out for delivery, delivered'}</Text>
            </View>
            <View style={[s.pushBtn, { borderColor: goldColor, backgroundColor: pushOn ? goldColor : 'transparent' }]}>
              {pushOn ? <Ionicons name="checkmark" size={12} color={onAcc} /> : null}
              <Text style={[s.pushBtnText, { color: pushOn ? onAcc : goldColor }]}>{pushOn ? 'On' : 'Turn on'}</Text>
            </View>
          </TouchableOpacity>
          {/* Push categories: what this phone is notified about */}
          <View style={[s.prefCard, { backgroundColor: cardBg, borderColor: border }, lift]}>
            {!pushOn ? (
              <View style={[s.prefOffNote, { backgroundColor: d.soft }]}>
                <Ionicons name="information-circle-outline" size={14} color={goldColor} />
                <Text style={[s.notifDesc, { color: txt, marginTop: 0, flex: 1 }]}>Turn on order updates above so these reach this phone.</Text>
              </View>
            ) : null}
            {PUSH_CATEGORY_ROWS.map((row, i) => (
              <View key={row.key} style={[s.prefRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: hair }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.notifLabel, { color: txt }]}>{row.label}</Text>
                  <Text style={[s.notifDesc, { color: txtSec }]}>{row.desc}</Text>
                </View>
                <Switch
                  value={pushPrefs[row.key]}
                  onValueChange={(v) => togglePushCategory(row.key, v)}
                  trackColor={{ false: isDark ? '#3A3A3C' : '#D1D5DB', true: goldColor }}
                  thumbColor="#FFFFFF"
                  {...({ activeThumbColor: "#FFFFFF" } as any)}
                  accessibilityLabel={`${row.label} notifications`}
                />
              </View>
            ))}
            <View style={[s.prefFooter, { borderTopColor: hair }]}>
              <Ionicons name="shield-checkmark-outline" size={14} color={txtSec} />
              <Text style={[s.notifDesc, { color: txtSec, marginTop: 0, flex: 1 }]}>Chats, calls, wallet and support replies always come through.</Text>
            </View>
          </View>
        </StaggeredSection>

        {/* Your badges */}
        <StaggeredSection delay={220} direction="up">
          {sectionTitle('Your badges', { text: 'Rewards', onPress: () => router.push('/rewards'), a11y: 'Open rewards' })}
          <View style={[s.achievementsCard, { backgroundColor: cardBg, borderColor: border }, lift]}>
            {Array.isArray(user?.badges) && user.badges.length > 0 ? (
              <View style={s.badgeGrid}>
                {user.badges.map((badgeName: string) => {
                  const v = badgeVisual(String(badgeName));
                  return (
                    <View
                      key={badgeName}
                      style={[s.badgeCard, { borderColor: v.color, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : `${v.color}12` }]}
                      accessible
                      accessibilityLabel={`${badgeName} badge: ${v.desc}`}
                    >
                      <Text style={s.badgeEmoji}>{v.emoji}</Text>
                      <Text style={[s.badgeTitle, { color: txt }]} numberOfLines={2}>{badgeName}</Text>
                      <Text style={[s.badgeDesc, { color: txtSec }]} numberOfLines={2}>{v.desc}</Text>
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={s.emptyAchievements}>
                <View style={[s.emptyIconWell, { backgroundColor: d.soft }]}>
                  <Ionicons name="ribbon-outline" size={26} color={goldColor} />
                </View>
                <Text style={[s.emptyAchievementsText, { color: txt }]}>No badges yet</Text>
                <Text style={[s.graySubText, { color: txtSec }]}>Your first order badge unlocks at 5 delivered orders</Text>
              </View>
            )}

            <View style={[s.achievementsFooter, { borderColor: hair }]}>
              <View style={s.footerLeft}>
                <Text style={[s.footerLabel, { color: txtSec }]}>ZenWe Points</Text>
                <Text style={[s.footerVal, { color: rewardGold }]}>{formatCount(user?.zenPoints)} points</Text>
              </View>
              <View style={[s.verticalDivider, { backgroundColor: hair }]} />
              <View style={s.footerRight}>
                <Text style={[s.footerLabel, { color: txtSec }]}>Next order badge</Text>
                <Text style={[s.footerVal, { color: txt }]}>
                  {nextMilestone ? `${completedOrders} / ${nextMilestone.threshold} orders` : allBadgesUnlocked ? 'All earned' : plural(completedOrders, 'order')}
                </Text>
              </View>
            </View>
          </View>
        </StaggeredSection>

        {/* Spin & deals + Your coupons (owner, 25 Nov 2026: Deals & spin lives here now, app/deals) */}
        <StaggeredSection delay={240} direction="up">
          {dealsOn ? (() => {
            const per = spinProg?.ordersPerSpin || ORDERS_PER_SPIN;
            const done = spinProg ? Math.min(per - 1, Math.max(0, spinProg.progress)) : 0;
            const ready = spinProg?.spinsAvailable || 0;
            return (
              <PressScale
                style={[s.spinCard, { backgroundColor: cardBg, borderColor: ready > 0 ? goldColor : border }, lift]}
                onPress={() => router.push('/deals' as any)}
                accessibilityRole="button"
                accessibilityLabel={['Spin and deals.', ready > 0 ? `${ready} spin${ready === 1 ? '' : 's'} ready.` : '', spinProg ? `${done} of ${per} orders to your next spin.` : ''].filter(Boolean).join(' ')}
              >
                <View style={s.spinCardRow}>
                  <View style={[s.spinIcon, { backgroundColor: d.soft }]}>
                    <Ionicons name="gift-outline" size={22} color={goldColor} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.spinTitle, { color: txt }]}>Spin & deals</Text>
                    <Text style={[s.spinSub, { color: txtSec }]} numberOfLines={2}>
                      {ready > 0 ? `${ready} spin${ready === 1 ? '' : 's'} ready to use · ` : ''}Spin the wheel, today's deals and coupons
                    </Text>
                  </View>
                  {ready > 0 ? (
                    <View style={[s.spinBadge, { backgroundColor: goldColor }]}>
                      <Text style={[s.spinBadgeText, { color: d.onAcc }]}>{ready}</Text>
                    </View>
                  ) : (
                    <Ionicons name="chevron-forward" size={18} color={txtSec} />
                  )}
                </View>
                <View style={s.spinSteps}>
                  {Array.from({ length: per }).map((_, i) => (
                    <View key={i} style={[s.spinStep, { backgroundColor: i < done ? goldColor : d.track }]} />
                  ))}
                </View>
                <Text style={[s.spinProgText, { color: txtSec }]}>
                  {spinProg ? `${done} of ${per} orders to your next spin` : `Every ${per} delivered orders earn a free spin`}
                </Text>
              </PressScale>
            );
          })() : null}
          {sectionTitle(
            coupons.length > 0 ? `Your coupons · ${coupons.length}` : 'Your coupons',
            dealsOn ? { text: 'Spin the wheel', onPress: () => router.push('/deals/spin' as any) } : undefined,
          )}
          {coupons.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.couponsScroll} contentContainerStyle={{ paddingRight: 16 }}>
              {coupons.map((cpn) => {
                const label = cpn.label || (cpn.type === 'FREEDEL' ? 'Free delivery' : 'Discount');
                const soon = typeof cpn.expiresInDays === 'number' && cpn.expiresInDays <= 1;
                const expires = typeof cpn.expiresInDays === 'number'
                  ? (cpn.expiresInDays <= 0 ? 'Expires today' : `Expires in ${cpn.expiresInDays} day${cpn.expiresInDays === 1 ? '' : 's'}`)
                  : 'No expiry';
                return (
                  // ZenWe coupon ticket: side notches in the page colour and a dashed tear line above the code.
                  <View key={cpn.id || cpn.code} style={[s.couponCard, { backgroundColor: cardBg, borderColor: goldColor }]}>
                    <View style={[s.couponNotch, s.couponNotchL, { backgroundColor: bg, borderColor: goldColor }]} />
                    <View style={[s.couponNotch, s.couponNotchR, { backgroundColor: bg, borderColor: goldColor }]} />
                    <View style={s.couponTopRow}>
                      <View style={[s.couponTypePill, { backgroundColor: d.soft }]}>
                        <Ionicons name={cpn.type === 'FREEDEL' ? 'bicycle-outline' : 'pricetag-outline'} size={11} color={goldColor} />
                        <Text style={[s.couponType, { color: goldColor }]}>{cpn.type === 'FREEDEL' ? 'Delivery' : 'Discount'}</Text>
                      </View>
                    </View>
                    <Text style={[s.couponHeader, { color: txt }]} numberOfLines={2}>{String(label)}</Text>
                    <View style={s.couponExpiryRow}>
                      <Ionicons name="time-outline" size={12} color={soon ? allergyInk : txtSec} />
                      <Text style={[s.couponExpiry, { color: soon ? allergyInk : txtSec }]}>{expires}</Text>
                    </View>
                    <View style={[s.couponTear, { borderColor: goldColor }]} />
                    <View style={[s.couponCodeRow, { backgroundColor: d.soft }]}>
                      <Text style={[s.couponCodeText, { color: goldColor }]} numberOfLines={1}>{cpn.code}</Text>
                      <TouchableOpacity
                        onPress={() => copyText(cpn.code, 'Coupon copied', `Use ${cpn.code} at checkout.`)}
                        style={[s.couponCopyBtn, { backgroundColor: goldColor }]}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityRole="button"
                        accessibilityLabel={`Copy coupon code ${cpn.code}`}
                      >
                        <Ionicons name="copy-outline" size={12} color={onAcc} />
                        <Text style={[s.couponCopyBtnText, { color: onAcc }]}>Copy</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          ) : (
            <View style={[s.emptyCard, { backgroundColor: cardBg, borderColor: border }, lift]}>
              <View style={[s.emptyIconWell, { backgroundColor: d.soft }]}>
                <Ionicons name="ticket-outline" size={24} color={goldColor} />
              </View>
              <Text style={[s.emptyText, { color: txt }]}>No coupons yet</Text>
              <Text style={[s.emptySubText, { color: txtSec, marginBottom: 14 }]}>{dealsOn ? 'Spin the wheel to win coupons' : 'Coupons you win show up here'}</Text>
              <PressScale
                style={[s.pillBtn, { backgroundColor: goldColor }]}
                onPress={() => router.push((dealsOn ? '/deals/spin' : '/rewards') as any)}
                accessibilityRole="button"
              >
                <Text style={[s.pillBtnText, { color: onAcc }]}>{dealsOn ? 'Spin the wheel' : 'Open rewards'}</Text>
              </PressScale>
            </View>
          )}
        </StaggeredSection>

        {/* Invite friends (real referral code from the account) */}
        {referralCode ? (
          <StaggeredSection delay={260} direction="up">
            {sectionTitle('Invite friends')}
            <View style={[s.buddyLinkCard, { backgroundColor: cardBg, borderColor: border }, lift]}>
              <View style={s.buddyLinkHeader}>
                <View style={[s.buddyLinkIconCircle, { backgroundColor: d.soft }]}>
                  <Ionicons name="people-outline" size={22} color={goldColor} />
                </View>
                <View style={s.buddyLinkHeaderText}>
                  <Text style={[s.buddyLinkTitle, { color: txt }]}>Invite friends to ZenWe</Text>
                  <Text style={[s.buddyLinkSubtitle, { color: txtSec }]}>
                    When a friend signs up with your code, you both get <Text style={{ color: goldColor, fontWeight: '800' }}>50 ZenWe Points</Text>
                  </Text>
                </View>
              </View>

              <View style={[s.buddyCodeRow, { backgroundColor: d.soft, borderColor: goldColor }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.buddyCodeLabel, { color: txtSec }]}>Your code</Text>
                  <Text style={[s.buddyCodeValue, { color: goldColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} selectable>{referralCode}</Text>
                </View>
                <TouchableOpacity
                  style={[s.buddyCopyChip, { backgroundColor: cardBg, borderColor: goldColor }]}
                  onPress={() => copyText(referralCode, 'Referral code copied')}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`Copy referral code ${referralCode}`}
                >
                  <Ionicons name="copy-outline" size={13} color={goldColor} />
                  <Text style={[s.buddyCopyChipText, { color: goldColor }]}>Copy</Text>
                </TouchableOpacity>
              </View>

              <PressScale
                style={s.buddyShareBtn}
                accessibilityRole="button"
                accessibilityLabel="Share my referral code"
                haptic
                onPress={async () => {
                  const name = user?.name?.split(' ')[0] || 'Your friend';
                  try {
                    await Share.share({
                      title: 'Join me on ZenWe',
                      message: `${name} invited you to ZenWe: campus food and essentials delivered to your hostel. Sign up with code ${referralCode} and you both get 50 ZenWe Points.`,
                    });
                  } catch (e) {
                    // share sheet dismissed
                  }
                }}
              >
                {/* Diet accent, not yellow: white text on #F9C440 was hard to read */}
                <LinearGradient colors={[goldColor, mixHex(goldColor, '#000000', isDark ? 0.3 : 0.18)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.buddyShareBtnGrad}>
                  <Ionicons name="share-social-outline" size={18} color={onAcc} />
                  <Text style={[s.buddyShareBtnText, { color: onAcc }]}>Share my code</Text>
                </LinearGradient>
              </PressScale>
            </View>
          </StaggeredSection>
        ) : null}

        {/* 🎁 Send a Gift (Elite Perk): off. The wallet is non-transferable order credit (the server answers
            403 TRANSFER_DISABLED), so the section is hidden until WALLET_GIFTS_ENABLED is switched back on. */}
        {WALLET_GIFTS_ENABLED && user?.isElite ? (
          <StaggeredSection delay={280} direction="up">
            <Text style={[s.sectionTitleText, { color: isDark ? goldColor : '#111', borderLeftColor: goldColor }]}>SEND A GIFT</Text>
            <View style={[s.giftCard, { backgroundColor: cardBg, borderColor: border }, lift]}>
              <Text style={[s.giftLabel, { color: txtSec }]}>GIFT WALLET MONEY TO A FRIEND (ELITE PERK)</Text>
              <TextInput
                value={giftPhone}
                onChangeText={(t) => setGiftPhone(tenDigitMobile(t))}
                placeholder="Friend's 10-digit mobile number"
                placeholderTextColor={isDark ? '#666' : '#999'}
                keyboardType="number-pad"
                maxLength={MOBILE_INPUT_MAX}
                editable={!sendingGift}
                style={[s.giftInput, { color: txt, borderColor: border }]}
              />
              <View style={s.giftButtonsRow}>
                {[50, 100, 200].map((amt) => (
                  <TouchableOpacity
                    key={amt}
                    disabled={sendingGift}
                    style={[s.giftAmtBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)', borderColor: border }, sendingGift && { opacity: 0.5 }]}
                    onPress={() => handleSendGift(amt)}
                  >
                    <Text style={[s.giftAmtText, { color: goldColor }]}>₹{amt}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {sendingGift ? <ActivityIndicator size="small" color={goldColor} style={{ marginTop: 8 }} /> : null}
              <Text style={s.giftSubText}>3 gifts per month • Paid from your Wallet</Text>
            </View>
          </StaggeredSection>
        ) : null}

        {/* Spending dashboard */}
        <StaggeredSection delay={300} direction="up">
          {sectionTitle('Your spending')}
          {statsState === 'loading' && !spendStats ? (
            <View style={{ marginHorizontal: 16, marginBottom: 20 }} accessibilityLabel="Loading your spending">
              <SkeletonList count={2} height={84} hint={false} />
            </View>
          ) : statsState === 'error' && !spendStats ? (
            <View style={[s.emptyCard, { backgroundColor: cardBg, borderColor: border }, lift]}>
              <View style={[s.emptyIconWell, { backgroundColor: d.soft }]}>
                <Ionicons name="cloud-offline-outline" size={22} color={goldColor} />
              </View>
              <Text style={[s.emptyText, { color: txt }]}>Couldn't load your spending</Text>
              <Text style={[s.emptySubText, { color: txtSec }]}>Check your connection, then try again.</Text>
              <PressScale
                style={[s.pillBtn, { backgroundColor: goldColor, marginTop: 14 }]}
                onPress={() => { setStatsState('loading'); fetchData('focus'); }}
                accessibilityRole="button"
              >
                <Ionicons name="refresh" size={14} color={onAcc} />
                <Text style={[s.pillBtnText, { color: onAcc }]}>Try again</Text>
              </PressScale>
            </View>
          ) : !hasSpend ? (
            <View style={[s.emptyCard, { backgroundColor: cardBg, borderColor: border }, lift]}>
              <View style={[s.emptyIconWell, { backgroundColor: d.soft }]}>
                <Ionicons name="receipt-outline" size={22} color={goldColor} />
              </View>
              <Text style={[s.emptyText, { color: txt, textAlign: 'center' }]}>Your spending shows up here after your first order</Text>
              <PressScale
                style={[s.pillBtn, { backgroundColor: goldColor, marginTop: 14 }]}
                onPress={() => router.push('/(tabs)' as any)}
                accessibilityRole="button"
                accessibilityLabel="Order now from places delivering to campus"
              >
                <Text style={[s.pillBtnText, { color: onAcc }]}>Order now</Text>
              </PressScale>
            </View>
          ) : (
            <View style={s.spendingWrapper}>
              {monthlySpend.length > 0 && (
                <View style={[s.chartCard, { backgroundColor: cardBg, borderColor: border }, lift]}>
                  <View style={s.chartHead}>
                    <Text style={[s.chartTitle, { color: txtSec, marginBottom: 0 }]}>Last 6 months</Text>
                    {sixMonthTotal > 0 ? <Text style={[s.chartTotal, { color: txt }]}>{formatINR(sixMonthTotal, { paise: 'never' })}</Text> : null}
                  </View>
                  <View style={s.chartRow}>
                    {(() => {
                      const max = Math.max(...monthlySpend.map((m: any) => Number(m.total) || 0), 1);
                      return monthlySpend.map((m: any, i: number) => {
                        const total = Number(m.total) || 0;
                        const barHeight = Math.max(6, (total / max) * 64);
                        const current = i === monthlySpend.length - 1;
                        const month = String(m.month || '').split(' ')[0];
                        return (
                          <View key={`${m.month}-${i}`} style={s.chartBarContainer} accessible accessibilityLabel={`${month}: ${formatINR(total, { paise: 'never' })}`}>
                            {total > 0 ? (
                              <Text style={[s.chartBarTotal, { color: current ? goldColor : txtSec }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                                {formatINR(total, { paise: 'never' })}
                              </Text>
                            ) : null}
                            <View
                              style={[
                                s.chartBar,
                                {
                                  height: barHeight,
                                  backgroundColor: current ? goldColor : d.track,
                                },
                              ]}
                            />
                            <Text style={[s.chartBarMonth, { color: current ? txt : txtSec }]}>{month}</Text>
                          </View>
                        );
                      });
                    })()}
                  </View>
                </View>
              )}

              {topItems.length > 0 && (
                <View style={[s.topItemsCard, { backgroundColor: cardBg, borderColor: border }, lift]}>
                  <Text style={[s.chartTitle, { color: txtSec, marginBottom: 4 }]}>Most ordered</Text>
                  {topItems.map((item: any, i: number) => (
                    <View key={`${item.name}-${i}`} style={[s.topItemRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: hair }]}>
                      <View style={s.topItemLeft}>
                        <View style={[s.rankWell, { backgroundColor: i === 0 ? goldColor : d.soft }]}>
                          <Text style={[s.rankText, { color: i === 0 ? onAcc : goldColor }]}>{i + 1}</Text>
                        </View>
                        <View style={{ marginLeft: 10, flexShrink: 1 }}>
                          <Text style={[s.topItemName, { color: txt }]} numberOfLines={1}>{item.name}</Text>
                          <Text style={[s.topItemCount, { color: txtSec }]}>Ordered {plural(item.count, 'time')}</Text>
                        </View>
                      </View>
                      <Text style={[s.topItemSpend, { color: txt }]}>{formatINR(item.spend)}</Text>
                    </View>
                  ))}
                </View>
              )}

              <View style={s.statsGridRow}>
                {[
                  // Tiles without real data are left out (no "—" placeholders).
                  Number.isFinite(avgOrder) && avgOrder > 0 ? { label: 'Avg order', value: formatINR(avgOrder), icon: 'cube-outline' } : null,
                  { label: 'Delivered', value: formatCount(completedOrders), icon: 'receipt-outline' },
                  { label: 'Streak', value: plural(streak, 'day'), icon: 'flame-outline' },
                  favRestaurant !== '—' ? { label: 'Favourite', value: favRestaurant, icon: 'heart-outline' } : null,
                ].filter((x): x is { label: string; value: string; icon: string } => !!x).map((stat) => (
                  <View key={stat.label} style={[s.smallStatCard, { backgroundColor: cardBg, borderColor: border }, lift]} accessible accessibilityLabel={`${stat.label}: ${stat.value}`}>
                    <View style={[s.statIconWell, { backgroundColor: d.soft }]}>
                      <Ionicons name={stat.icon as any} size={16} color={goldColor} />
                    </View>
                    <Text style={[s.smallStatVal, { color: txt }]} numberOfLines={1}>
                      {stat.value}
                    </Text>
                    <Text style={[s.smallStatLabel, { color: txtSec }]}>{stat.label}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </StaggeredSection>

        {/* Help, support and about */}
        <StaggeredSection delay={320} direction="up">
          {sectionTitle('Help & support')}
          <View style={s.supportGrid}>
            {([
              { icon: 'help-buoy-outline', title: 'Support tickets', desc: 'Report an issue & track it', href: '/support', a11y: 'Support tickets: report an issue and track it' },
              { icon: 'help-circle-outline', title: 'Help and FAQ', desc: 'Hours, payments, refunds', href: '/help', a11y: 'Help and FAQ' },
              { icon: 'information-circle-outline', title: 'About ZenWe', desc: 'Version & info', href: '/about', a11y: 'About ZenWe: version and info' },
            ] as const).map((t) => (
              <PressScale
                key={t.href}
                style={[s.supportBtn, { backgroundColor: cardBg, borderColor: border }, lift]}
                onPress={() => router.push(t.href as any)}
                accessibilityRole="button"
                accessibilityLabel={t.a11y}
              >
                <View style={[s.supportIconWell, { backgroundColor: d.soft }]}>
                  <Ionicons name={t.icon} size={19} color={goldColor} />
                </View>
                <Text style={[s.supportBtnTitle, { color: txt }]} numberOfLines={2}>{t.title}</Text>
                <Text style={[s.supportBtnDesc, { color: txtSec }]} numberOfLines={2}>{t.desc}</Text>
              </PressScale>
            ))}
          </View>
        </StaggeredSection>

        {/* Settings: preferences, help and legal, account, delete, version */}
        <StaggeredSection delay={340} direction="up">
          <ProfileSettingsSection
            signedIn
            soundsOn={soundsOn}
            onSoundsChange={(v) => { setSoundsOn(v); setSoundsEnabled(v); }}
            onOpenHelp={() => router.push('/help' as any)}
            onSignOut={() => {
              Alert.alert(
                'Sign out?',
                'You can sign back in anytime with your mobile number.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Sign out',
                    style: 'destructive',
                    onPress: async () => {
                      await logout();
                      router.replace('/login');
                    },
                  },
                ],
              );
            }}
            // Account deletion (Google Play requirement): anonymises the account + deletes personal data
            onDeleteAccount={() => setShowDeleteAccount(true)}
          />
        </StaggeredSection>

      </Animated.ScrollView>
      <StatusBarScrim color={d.top} scrollY={scrollY} />

      {/* ─── Modal: edit profile ─── */}
      {/* Edit profile as a full-screen form (owner, 10 Nov 2026: fill it like a form; fields shrank and the colours
          merged): diet band header, three section cards, full-width bordered fields, Save fixed at the bottom. */}
      <Modal visible={isEditing} animationType="slide" transparent={false} statusBarTranslucent onRequestClose={closeEditor}>
        <View style={{ flex: 1, backgroundColor: isDark ? colors.bg : d.pageDeep }}>
          <View style={[s.formHeader, { paddingTop: topPad + 10, backgroundColor: d.top }]}>
            <TouchableOpacity onPress={closeEditor} disabled={savingProfile} style={[s.formClose, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF' }]} accessibilityRole="button" accessibilityLabel="Close without saving">
              <Ionicons name="close" size={22} color={d.dk} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={[s.formTitle, { color: d.dk }]} accessibilityRole="header">Edit profile</Text>
              <Text style={[s.formSub, { color: d.dk }]}>Fields marked * are needed for delivery</Text>
            </View>
          </View>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <ScrollView
              contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={[s.formCard, { backgroundColor: isDark ? colors.card : '#FFFFFF', borderColor: isDark ? colors.border : 'rgba(17,17,26,0.06)' }]}>
              <View style={s.formSectionRow}>
                <Ionicons name="camera-outline" size={17} color={goldColor} />
                <Text style={[s.formSectionText, { color: txt }]}>Profile photo</Text>
              </View>

              {/* Avatar preview */}
              <View style={{ alignItems: 'center', marginVertical: 12 }}>
                <TouchableOpacity
                  onPress={handleUploadLocalImage}
                  disabled={uploadingImage || savingProfile}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Change profile photo"
                >
                  <View style={[s.editAvatar, { borderColor: goldColor, backgroundColor: isDark ? '#1C1917' : d.soft }]}>
                    <Avatar
                      uri={editProfileImage}
                      style={{ width: '100%', height: '100%' }}
                      fallback={<Text style={{ fontSize: 28, fontWeight: '800', color: goldColor }}>{initials}</Text>}
                    />
                  </View>
                  <View style={[s.editAvatarBadge, { backgroundColor: goldColor, borderColor: isDark ? colors.card : '#FFFFFF' }]}>
                    {uploadingImage ? <ActivityIndicator size="small" color={onAcc} /> : <Ionicons name="camera" size={14} color={onAcc} />}
                  </View>
                </TouchableOpacity>
                {editProfileImage ? (
                  <TouchableOpacity
                    onPress={() => setEditProfileImage(null)}
                    style={s.removePhotoBtn}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel="Remove photo"
                  >
                    <Ionicons name="trash-outline" size={13} color={allergyInk} />
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: allergyInk }}>Remove photo</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <TouchableOpacity
                style={[s.localUploadBtn, { backgroundColor: d.soft, borderColor: goldColor }, (uploadingImage || savingProfile) && { opacity: 0.6 }]}
                onPress={handleUploadLocalImage}
                disabled={uploadingImage || savingProfile}
                accessibilityRole="button"
                accessibilityState={{ disabled: uploadingImage || savingProfile, busy: uploadingImage }}
              >
                {uploadingImage ? (
                  <ActivityIndicator size="small" color={goldColor} />
                ) : (
                  <>
                    <Ionicons name="images-outline" size={16} color={goldColor} />
                    <Text style={[s.localUploadBtnText, { color: goldColor }]}>{isDataUriImage ? 'Choose a different photo' : 'Choose from gallery'}</Text>
                  </>
                )}
              </TouchableOpacity>

              {/* Only without a photo: it showed the stored photo's server address (3 Nov 2026). */}
              {!isDataUriImage && !editProfileImage ? (
                <>
                  <Text style={[s.inputLabel, { color: txtSec }]}>Or paste an image link</Text>
                  <TextInput
                    value={editProfileImage || ''}
                    onChangeText={(t) => setEditProfileImage(t.trim() ? t.trim() : null)}
                    placeholder="https://…"
                    placeholderTextColor={txtSec}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    onFocus={() => setFocusField('photo')}
                    onBlur={() => { setFocusField(null); touch('photo'); }}
                    style={fieldStyle('photo')}
                  />
                  {errText('photo')}
                </>
              ) : null}

              </View>

              <View style={[s.formCard, { backgroundColor: isDark ? colors.card : '#FFFFFF', borderColor: isDark ? colors.border : 'rgba(17,17,26,0.06)' }]}>
              <View style={s.formSectionRow}>
                <Ionicons name="person-outline" size={17} color={goldColor} />
                <Text style={[s.formSectionText, { color: txt }]}>Your details</Text>
              </View>
              {/* Name */}
              <Text style={[s.inputLabel, { color: txtSec }]}>Full name *</Text>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                placeholder="Your name"
                placeholderTextColor={txtSec}
                maxLength={50}
                autoCapitalize="words"
                textContentType="name"
                autoComplete="name"
                onFocus={() => setFocusField('name')}
                onBlur={() => { setFocusField(null); touch('name'); setEditName((v) => v.trim().replace(/\s+/g, ' ')); }}
                style={fieldStyle('name')}
              />
              {errText('name')}

              {/* Mobile Number */}
              <Text style={[s.inputLabel, { color: txtSec }]}>Mobile number *</Text>
              <TextInput
                value={editPhone}
                onChangeText={(t) => {
                  setEditPhone(tenDigitMobile(t));
                  if (otpSent) { setOtpSent(false); setOtpCode(''); }
                }}
                placeholder="10-digit mobile number"
                placeholderTextColor={txtSec}
                keyboardType="number-pad"
                maxLength={MOBILE_INPUT_MAX}
                textContentType="telephoneNumber"
                onFocus={() => setFocusField('phone')}
                onBlur={() => { setFocusField(null); touch('phone'); }}
                style={fieldStyle('phone')}
              />
              {errText('phone')}
              {phoneChanged && !fieldErrors.phone ? (
                <View style={{ marginTop: -4, marginBottom: 8 }}>
                  {otpSent ? (
                    <>
                      <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600', marginBottom: 6 }}>
                        Enter the 6-digit OTP we sent to +91 {normalizedEditPhone}
                      </Text>
                      <TextInput
                        value={otpCode}
                        onChangeText={(t) => setOtpCode(t.replace(/\D/g, '').slice(0, 6))}
                        placeholder="6-digit OTP"
                        accessibilityLabel="OTP sent to your new number"
                        placeholderTextColor={txtSec}
                        keyboardType="number-pad"
                        maxLength={6}
                        textContentType="oneTimeCode"
                        autoComplete="sms-otp"
                        style={[s.modalInput, { color: txt, backgroundColor: inputBg, borderColor: goldColor, letterSpacing: 6, textAlign: 'center' }]}
                      />
                      <TouchableOpacity onPress={sendPhoneOtp} disabled={sendingOtp || resendIn > 0} style={{ alignSelf: 'flex-end', padding: 6 }} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }} accessibilityRole="button">
                        <Text style={{ fontSize: 12, fontWeight: '600', color: resendIn > 0 ? txtSec : goldColor }}>
                          {sendingOtp ? 'Sending…' : resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend OTP'}
                        </Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600' }}>
                      We'll text an OTP to the new number to confirm it's yours.
                    </Text>
                  )}
                </View>
              ) : null}

              {/* Email */}
              <Text style={[s.inputLabel, { color: txtSec }]}>Email (optional)</Text>
              <TextInput
                value={editEmail}
                onChangeText={(t) => {
                  setEditEmail(t);
                  if (emailCodeSent) { setEmailCodeSent(false); setEmailCode(''); }
                }}
                placeholder="you@example.com"
                placeholderTextColor={txtSec}
                keyboardType="email-address"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={100}
                textContentType="emailAddress"
                onFocus={() => setFocusField('email')}
                onBlur={() => { setFocusField(null); touch('email'); setEditEmail((v) => v.trim()); }}
                style={fieldStyle('email')}
              />
              {errText('email')}
              {emailChanged && !fieldErrors.email ? (
                <View style={{ marginTop: -4, marginBottom: 8 }}>
                  {emailCodeSent ? (
                    <>
                      <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600', marginBottom: 6 }}>
                        Enter the 6-digit code we emailed to {normalizedEditEmail}
                      </Text>
                      <TextInput
                        value={emailCode}
                        onChangeText={(t) => setEmailCode(t.replace(/\D/g, '').slice(0, 6))}
                        placeholder="6-digit code"
                        accessibilityLabel="Code sent to your new email"
                        placeholderTextColor={txtSec}
                        keyboardType="number-pad"
                        maxLength={6}
                        textContentType="oneTimeCode"
                        autoComplete="one-time-code"
                        style={[s.modalInput, { color: txt, backgroundColor: inputBg, borderColor: goldColor, letterSpacing: 6, textAlign: 'center' }]}
                      />
                      <TouchableOpacity onPress={sendEmailCode} disabled={sendingEmailCode || emailResendIn > 0} style={{ alignSelf: 'flex-end', padding: 6 }} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }} accessibilityRole="button">
                        <Text style={{ fontSize: 12, fontWeight: '600', color: emailResendIn > 0 ? txtSec : goldColor }}>
                          {sendingEmailCode ? 'Sending…' : emailResendIn > 0 ? `Resend in ${emailResendIn}s` : 'Resend code'}
                        </Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <Text style={{ fontSize: 12, color: txtSec, fontWeight: '600' }}>
                      We'll email a code to the new address to confirm it's yours.
                    </Text>
                  )}
                </View>
              ) : null}

              {/* Bio/About */}
              <Text style={[s.inputLabel, { color: txtSec }]}>About me</Text>
              <TextInput
                value={editAbout}
                onChangeText={setEditAbout}
                placeholder="Write something about yourself…"
                placeholderTextColor={txtSec}
                multiline
                numberOfLines={3}
                maxLength={BIO_MAX}
                onFocus={() => setFocusField('about')}
                onBlur={() => setFocusField(null)}
                style={fieldStyle('about', { height: 80, textAlignVertical: 'top', paddingTop: 10 })}
              />
              <Text style={{ fontSize: 12, fontWeight: editAbout.length >= BIO_MAX - 10 ? '700' : '500', color: editAbout.length >= BIO_MAX - 10 ? allergyInk : txtSec, textAlign: 'right', marginTop: -4, marginBottom: 6, fontVariant: ['tabular-nums'] }} accessibilityLabel={`${BIO_MAX - editAbout.length} characters left`}>{editAbout.length}/{BIO_MAX}</Text>

              {/* Where you live (10 Nov 2026): block chips, then Block + Room side by side, then the other address and City */}
              </View>

              <View style={[s.formCard, { backgroundColor: isDark ? colors.card : '#FFFFFF', borderColor: isDark ? colors.border : 'rgba(17,17,26,0.06)', zIndex: 5 }]}>
              <View style={s.formSectionRow}>
                <Ionicons name="location-outline" size={17} color={goldColor} />
                <Text style={[s.formSectionText, { color: txt }]}>Where you live</Text>
              </View>
              {myHostelCampuses.some((c) => c.blocks.length) ? <Text style={[s.inputLabel, { color: txtSec }]}>Pick your hostel block</Text> : null}
              {myHostelCampuses.length > 0 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {myHostelCampuses.flatMap((c) => c.blocks.map((b) => ({ key: `${c.code}:${b}`, block: b }))).filter((x, i, arr) => arr.findIndex((y) => y.block === x.block) === i).slice(0, 32).map(({ key, block }) => {
                    const on = editHostelBlock.toLowerCase() === block.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={key}
                        onPress={() => setEditHostelBlock(on ? '' : block)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={`Hostel block ${block}`}
                        style={[s.blockChip, { borderColor: on ? goldColor : inputBorder, backgroundColor: on ? goldColor : inputBg }]}
                      >
                        {on ? <Ionicons name="checkmark" size={12} color={onAcc} /> : null}
                        <Text style={{ fontSize: 12.5, fontWeight: on ? '800' : '600', color: on ? onAcc : txt }}>{block}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
              <View style={s.twoCol}>
                <View style={{ flex: 1.35 }}>
                  <Text style={[s.inputLabel, { color: txtSec }]}>Hostel block *</Text>
                  <TextInput
                    value={editHostelBlock}
                    onChangeText={(t) => setEditHostelBlock(t.slice(0, HOSTEL_BLOCK_MAX))}
                    placeholder={myHostelCampuses.some((c) => c.blocks.length) ? 'Or type it' : 'Hostel or block'}
                    placeholderTextColor={txtSec}
                    maxLength={HOSTEL_BLOCK_MAX}
                    onFocus={() => setFocusField('block')}
                    onBlur={() => { setFocusField(null); touch('block'); }}
                    style={fieldStyle('block')}
                  />
                  {errText('block')}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.inputLabel, { color: txtSec }]}>Room *</Text>
                  <TextInput
                    value={editRoom}
                    onChangeText={(t) => setEditRoom(t.replace(/^\s*room\s*/i, '').slice(0, ROOM_NUMBER_MAX))}
                    placeholder="e.g. 304"
                    placeholderTextColor={txtSec}
                    maxLength={ROOM_NUMBER_MAX}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    onFocus={() => setFocusField('room')}
                    onBlur={() => { setFocusField(null); touch('room'); touch('block'); }}
                    style={fieldStyle('room')}
                  />
                  {errText('room')}
                </View>
              </View>

              {/* Delivery Address Auto-complete */}
              <Text style={[s.inputLabel, { color: txtSec }]}>Other address (optional)</Text>
              {/* Full width like the other fields (the bare wrapper shrank it to its text and centred it). */}
              <View style={{ zIndex: 99, alignSelf: 'stretch' }}>
                <TextInput
                  value={editAddress}
                  onChangeText={(text) => {
                    setEditAddress(text);
                    fetchAddressSuggestions(text);
                  }}
                  placeholder="Street, area or landmark"
                  placeholderTextColor={txtSec}
                  maxLength={200}
                  onFocus={() => setFocusField('address')}
                  onBlur={() => { setFocusField(null); touch('address'); }}
                  style={fieldStyle('address', { paddingRight: 40 })}
                />
                {editAddress ? (
                  <TouchableOpacity onPress={() => { setEditAddress(''); setSuggestions([]); setShowSuggestions(false); }} style={s.clearBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Clear address">
                    <Ionicons name="close-circle" size={18} color={txtSec} />
                  </TouchableOpacity>
                ) : null}
                {errText('address')}

                {showSuggestions && suggestions.length > 0 && (
                  <View style={[s.suggestionsBox, { backgroundColor: isDark ? colors.card : '#FFFFFF', borderColor: inputBorder }, lift]}>
                    {suggestions.map((item, i) => {
                      const full = String(item.display_name || '');
                      const head = String(item.name || full.split(',')[0] || '').trim();
                      const rest = full.split(',').slice(1, 4).join(',').trim();
                      return (
                        <TouchableOpacity
                          key={item.place_id || i}
                          onPress={() => handleSelectSuggestion(item)}
                          style={[s.suggestionItem, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: inputBorder }]}
                          accessibilityRole="button"
                          accessibilityLabel={`Use ${full}`}
                        >
                          <View style={[s.suggestionPin, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : d.soft }]}>
                            <Ionicons name="location" size={14} color={goldColor} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={[s.suggestionText, { color: txt }]} numberOfLines={1}>{head}</Text>
                            {rest ? <Text style={{ fontSize: 11.5, color: txtSec, marginTop: 1 }} numberOfLines={1}>{rest}</Text> : null}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* City */}
              <Text style={[s.inputLabel, { color: txtSec }]}>City</Text>
              <TextInput
                value={editCity}
                onChangeText={setEditCity}
                placeholder="City"
                placeholderTextColor={txtSec}
                maxLength={60}
                autoCapitalize="words"
                onFocus={() => setFocusField('city')}
                onBlur={() => { setFocusField(null); touch('city'); }}
                style={fieldStyle('city')}
              />
              {errText('city')}
              {campusCity && !editCity.trim() ? (
                <TouchableOpacity onPress={() => setEditCity(campusCity)} style={[s.useCityChip, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : d.soft }]} accessibilityRole="button" accessibilityLabel={`Use ${campusCity} as your city`}>
                  <Ionicons name="navigate-outline" size={13} color={goldColor} />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: goldColor }}>Use {campusCity}</Text>
                </TouchableOpacity>
              ) : null}
              {triedSave && Object.keys(fieldErrors).length ? (
                <View style={[s.errorSummary, { backgroundColor: allergyTint }]} accessibilityLiveRegion="polite">
                  <Ionicons name="alert-circle-outline" size={15} color={allergyInk} />
                  <Text style={[s.fieldError, { color: allergyInk, marginTop: 0, marginBottom: 0, marginLeft: 0, flex: 1 }]}>Fix the fields marked in red to save.</Text>
                </View>
              ) : null}

              </View>
            </ScrollView>
              <View style={[s.formFooter, { backgroundColor: isDark ? colors.card : '#FFFFFF', borderTopColor: isDark ? colors.border : 'rgba(17,17,26,0.08)' }]}>
                <TouchableOpacity
                  style={[s.modalCancelBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)' }]}
                  onPress={closeEditor}
                  disabled={savingProfile}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel without saving"
                >
                  <Text style={[s.modalCancelBtnText, { color: txt }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.modalSaveBtn, { backgroundColor: goldColor }, (savingProfile || sendingOtp || sendingEmailCode) && { opacity: 0.7 }]}
                  onPress={handleUpdateProfile}
                  disabled={savingProfile || sendingOtp || sendingEmailCode}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{ busy: savingProfile || sendingOtp || sendingEmailCode, disabled: savingProfile || sendingOtp || sendingEmailCode }}
                >
                  {savingProfile || sendingOtp || sendingEmailCode ? (
                    <ActivityIndicator size="small" color={onAcc} />
                  ) : (
                    <>
                      <Ionicons name={(phoneChanged && !otpSent) || (emailChanged && !emailCodeSent) ? 'shield-checkmark-outline' : 'checkmark'} size={16} color={onAcc} />
                      <Text style={[s.modalSaveBtnText, { color: onAcc }]}>{phoneChanged && !otpSent ? 'Verify number' : emailChanged && !emailCodeSent ? 'Verify email' : 'Save changes'}</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
      </KeyboardAvoidingView>
        </View>
      </Modal>

      <DeleteAccountModal
        visible={showDeleteAccount}
        phone={user?.phone}
        onClose={() => setShowDeleteAccount(false)}
        onDeleted={async () => {
          setShowDeleteAccount(false);
          await logout();
          router.replace('/login');
        }}
      />

      {/* ─── About ZCS ─── */}

    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? 40 : 50,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  profileCard: {
    marginHorizontal: 16,
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderRadius: 28,
    borderWidth: 1.5,
    marginBottom: 20,
    ...SHADOWS.card,
  },
  profileCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 16,
  },
  avatarOuterRing: {
    position: 'relative',
  },
  avatarRingGradient: {
    width: 88,
    height: 88,
    borderRadius: 44,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontSize: 24,
    fontWeight: '700',
  },
  streakBadge: {
    position: 'absolute',
    bottom: -2,
    right: -4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 2,
  },
  streakBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFF',
    fontVariant: ['tabular-nums'],
  },
  avatarEditChip: {
    position: 'absolute',
    top: 0,
    right: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBadges: {
    alignItems: 'flex-end',
    gap: 8,
  },
  zenvyBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    ...SHADOWS.goldGlow,
  },
  zenvyBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#000',
    letterSpacing: 0.4,
  },
  zenvyDots: {
    flexDirection: 'row',
    gap: 2,
  },
  zenvyDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  streakCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  streakCapsuleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFF',
  },
  name: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.3,
    lineHeight: 30,
    marginBottom: 2,
    textAlign: 'left',
    alignSelf: 'flex-start',
  },
  tierText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 14,
    alignSelf: 'flex-start',
  },
  barcodeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
    marginBottom: 14,
  },
  barcodeCode: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  barcodeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  primaryAddressBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    width: '100%',
    gap: 10,
    marginBottom: 4,
  },
  addrIconWell: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  addrKicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3, marginBottom: 1 },
  primaryAddressText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  editPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  editAddrText: {
    fontSize: 12,
    fontWeight: '800',
  },
  infoBlock: { width: '100%', gap: 10, marginVertical: 12 },
  infoTile: { paddingHorizontal: 12, paddingVertical: 11, borderRadius: 14, borderWidth: 1 },
  infoLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  infoLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  infoValue: { fontSize: 13.5, lineHeight: 19 },
  infoValueStrong: { fontSize: 13.5, fontWeight: '700' },
  telemetryContainer: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginTop: 4,
  },
  telemetryGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  telemetryItem: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  telemetryBorder: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  telemetryLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  telemetryVal: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  historyLink: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 3 },
  historyLinkText: { fontSize: 12, fontWeight: '800' },
  progressContainer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  progressTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  progressHint: { fontSize: 11.5, fontWeight: '600', marginTop: 6 },
  progressVal: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  spinCard: { borderWidth: 1, borderRadius: 20, padding: 16, marginHorizontal: 16, marginBottom: 8 },
  spinCardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  spinIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  spinTitle: { fontSize: 16, fontWeight: '800' },
  spinSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  spinBadge: { minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  spinBadgeText: { fontSize: 13, fontWeight: '800' },
  spinSteps: { flexDirection: 'row', gap: 5, marginTop: 12 },
  spinStep: { flex: 1, height: 6, borderRadius: 3 },
  spinProgText: { fontSize: 12, fontWeight: '700', marginTop: 6 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 10,
    marginBottom: 10,
    gap: 10,
  },
  // ZenWe signature: 4px brand accent bar before every section title
  sectionBar: { width: 4, height: 18, borderRadius: 2 },
  sectionTitleText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  sectionLink: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4 },
  sectionAddBtn: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  emptyCard: {
    marginHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  emptySubText: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 4,
    textAlign: 'center',
  },
  emptyIconWell: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  pillBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, paddingHorizontal: 20, borderRadius: 999 },
  pillBtnText: { fontSize: 13, fontWeight: '800' },
  dietCard: {
    marginHorizontal: 16,
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  dietLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 10,
  },
  dietModeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  dietModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
  },
  dietModeBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  foodMark: { width: 12, height: 12, borderRadius: 2, borderWidth: 1.4, alignItems: 'center', justifyContent: 'center' },
  foodMarkDot: { width: 5, height: 5, borderRadius: 2.5 },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 14,
  },
  allergyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  allergyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 34,
    maxWidth: '100%',
    borderRadius: 999,
    borderWidth: 1,
  },
  allergyBadgeText: {
    fontSize: 12.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  allergyInputRow: {
    flexDirection: 'row',
    gap: 8,
    height: 44,
    marginTop: 4,
  },
  allergyInput: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 13,
    fontWeight: '600',
  },
  allergyAddBtn: {
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allergyAddBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFF',
  },
  hintRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 10 },
  hintText: { flex: 1, fontSize: 12, lineHeight: 17 },
  pushBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pushBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  prefOffNote: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, marginTop: 8, marginBottom: 2 },
  prefFooter: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 10, marginTop: 2, borderTopWidth: StyleSheet.hairlineWidth },
  notifIconOuter: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  notifDesc: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    marginTop: 2,
  },
  achievementsCard: {
    marginHorizontal: 16,
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  // Wraps three to a row: with many badges the old single row squeezed every title into a sliver.
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  badgeCard: {
    flexBasis: '31%',
    flexGrow: 1,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  badgeEmoji: {
    fontSize: 22,
    marginBottom: 6,
  },
  badgeTitle: {
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  badgeDesc: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 3,
  },
  emptyAchievements: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  emptyAchievementsText: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  graySubText: {
    fontSize: 12.5,
    fontWeight: '500',
    textAlign: 'center',
  },
  achievementsFooter: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 14,
    paddingTop: 12,
  },
  footerLeft: {
    flex: 1,
    alignItems: 'flex-start',
  },
  footerRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  verticalDivider: {
    width: StyleSheet.hairlineWidth,
  },
  footerLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
  },
  footerVal: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  couponsScroll: {
    paddingLeft: 16,
    marginBottom: 20,
  },
  couponCard: {
    width: 228,
    borderRadius: 18,
    borderWidth: 1.5,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginRight: 12,
    overflow: 'hidden',
  },
  // Half-circle notches on both sides (a circle in the page colour, clipped by the card edge)
  couponNotch: { position: 'absolute', top: 74, width: 18, height: 18, borderRadius: 9, borderWidth: 1.5 },
  couponNotchL: { left: -10 },
  couponNotchR: { right: -10 },
  couponTopRow: { flexDirection: 'row', alignItems: 'center' },
  couponTypePill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  couponType: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  couponHeader: {
    fontSize: 15.5,
    fontWeight: '800',
    lineHeight: 20,
    marginTop: 8,
    minHeight: 20,
  },
  couponExpiryRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  couponExpiry: { fontSize: 12, fontWeight: '700' },
  couponTear: { borderTopWidth: 1.5, borderStyle: 'dashed', marginTop: 12, marginBottom: 10, marginHorizontal: 2, opacity: 0.5 },
  couponCodeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 6,
  },
  couponCodeText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  couponCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  couponCopyBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFF',
  },
  buddyLinkCard: {
    marginHorizontal: 16,
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    marginBottom: 20,
  },
  buddyLinkHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
    gap: 12,
  },
  buddyLinkIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buddyLinkHeaderText: {
    flex: 1,
  },
  buddyLinkTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 3,
  },
  // lineHeight was 13 on 12px text: the second line was clipped
  buddyLinkSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 18,
  },
  buddyCodeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 10,
  },
  buddyCodeLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 3,
  },
  buddyCodeValue: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 2.5,
  },
  buddyCopyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  buddyCopyChipText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  buddyShareBtn: {
    marginTop: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  buddyShareBtnGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    gap: 8,
  },
  buddyShareBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFF',
  },
  giftCard: {
    marginHorizontal: 16,
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  giftLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 10,
  },
  giftInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
  },
  giftButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  giftAmtBtn: {
    flex: 1,
    borderWidth: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  giftAmtText: {
    fontSize: 12,
    fontWeight: '700',
  },
  giftSubText: {
    fontSize: 12,
    color: '#666',
    fontWeight: '600',
    textAlign: 'center',
  },
  spendingWrapper: {
    marginHorizontal: 16,
    gap: 12,
    marginBottom: 20,
  },
  chartCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
  },
  chartTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 14,
  },
  chartHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 },
  chartTotal: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  // Taller than the bar + both labels, so the month and amount never get clipped
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 118,
    paddingTop: 6,
  },
  chartBarContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
    paddingHorizontal: 2,
  },
  chartBar: {
    width: 18,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  chartBarMonth: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 6,
  },
  chartBarTotal: {
    fontSize: 10.5,
    fontWeight: '700',
    marginBottom: 4,
    fontVariant: ['tabular-nums'],
  },
  topItemsCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
  },
  topItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  topItemLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  rankWell: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontSize: 12.5, fontWeight: '800' },
  topItemName: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  topItemCount: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  topItemSpend: {
    fontSize: 13.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statsGridRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  smallStatCard: {
    flexBasis: '46%',
    flexGrow: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  statIconWell: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  smallStatVal: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  smallStatLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  supportGrid: {
    flexDirection: 'row',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 20,
  },
  supportBtn: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  supportIconWell: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  supportBtnTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 8,
  },
  supportBtnDesc: {
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 15,
    textAlign: 'center',
    marginTop: 3,
  },
  prefCard: {
    marginHorizontal: 16,
    marginTop: 0,
    marginBottom: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    paddingBottom: 12,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  themeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1.5,
    marginBottom: 10,
  },

  // Modal styles
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#888',
    letterSpacing: 0.2,
    alignSelf: 'flex-start',
    marginTop: 14,
    marginBottom: 7,
  },
  formHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 18, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 },
  formClose: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  formTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.3 },
  formSub: { fontSize: 12.5, fontWeight: '600', opacity: 0.7, marginTop: 2 },
  formCard: { borderRadius: 22, borderWidth: 1, padding: 16, marginBottom: 14, alignItems: 'stretch', shadowColor: '#1b1a17', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  formSectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  formSectionText: { fontSize: 15.5, fontWeight: '900' },
  formFooter: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 18, borderTopWidth: 1 },
  modalInput: {
    alignSelf: 'stretch',
    width: '100%',
    height: 52,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#FFF',
    fontWeight: '600',
    marginBottom: 6,
  },
  localUploadBtn: {
    alignSelf: 'stretch',
    width: '100%',
    flexDirection: 'row',
    gap: 8,
    minHeight: 48,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(212, 175, 122, 0.4)',
    backgroundColor: 'rgba(212, 175, 122, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  twoCol: { alignSelf: 'stretch', flexDirection: 'row', gap: 10 },
  clearBtn: { position: 'absolute', right: 12, top: 15 },
  useCityChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, marginTop: 2, marginBottom: 6 },
  fieldError: {
    alignSelf: 'flex-start',
    fontSize: 11.5,
    fontWeight: '600',
    color: '#DC2626',
    marginTop: -3,
    marginBottom: 6,
    marginLeft: 2,
  },
  localUploadBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  suggestionsBox: {
    backgroundColor: '#1E1E22',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 14,
    width: '100%',
    maxHeight: 150,
    position: 'absolute',
    top: 52,
    zIndex: 9999,
    overflow: 'scroll',
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  suggestionPin: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  suggestionText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
  },
  modalCancelBtn: {
    flex: 1,
    height: 50,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFF',
  },
  modalSaveBtn: {
    flex: 1.6,
    height: 50,
    borderRadius: 999,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFF',
  },
  editAvatar: { width: 92, height: 92, borderRadius: 46, overflow: 'hidden', borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  editAvatarBadge: { position: 'absolute', right: -2, bottom: 2, width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  removePhotoBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, paddingVertical: 4, paddingHorizontal: 6 },
  blockChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, minHeight: 34, borderRadius: 999, borderWidth: 1 },
  errorSummary: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'stretch', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, marginTop: 12 },
  // Header band + signed-out card
  topBand: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 18, marginBottom: 14, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  topBandTitle: { flex: 1, fontSize: 21, fontWeight: '800', letterSpacing: -0.2 },
  topBandAction: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, height: 36, borderRadius: 999 },
  topBandActionText: { fontSize: 13, fontWeight: '800' },
  guestCard: { marginHorizontal: 16, marginBottom: 20, borderRadius: 24, borderWidth: 1, alignItems: 'center', paddingHorizontal: 22, paddingTop: 26, paddingBottom: 22 },
  guestIconWell: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  guestTitle: { fontSize: 19, fontWeight: '800', textAlign: 'center', marginBottom: 6 },
  guestText: { fontSize: 13.5, lineHeight: 20, textAlign: 'center', marginBottom: 20, maxWidth: 300 },
  guestBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, alignSelf: 'stretch', borderRadius: 999 },
  guestBtnText: { fontSize: 15, fontWeight: '800' },

});
