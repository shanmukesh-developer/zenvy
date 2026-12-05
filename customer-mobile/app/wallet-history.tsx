// C5 Wallet history: every change of the wallet from GET /api/users/wallet/transactions (newest
// first, 20 per page). Each row: what it was (label), +/- amount in green / red, date, the balance right
// after it, and a link to the order / booking / registration it belongs to. Real server data only.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, Platform } from 'react-native';
import ActivityIndicator from '../components/ZenLoader'; // ZenWe loader (bowl + steam) in place of the circular spinner
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch, readJson, NETWORK_ERROR_MESSAGE } from '../utils/auth';
import { ENDPOINTS } from '../constants/api';
import { formatINR, formatISTDateTime, formatISTDate } from '../utils/format';
import { useTopInset } from '../utils/useTopInset';
import { STATUS, shadow as othersShadow } from '../modules/others/othersTheme';
import { useDietLight } from '../components/local/dietLightTheme';
import { mixHex } from '../utils/themeNow';
import { PressScale, FadeInUp, StateCard, SkeletonList } from '../modules/others/motion';

interface WalletTx {
  id: string;
  type: string;
  label: string;
  amount: number;
  direction: 'credit' | 'debit';
  balanceAfter: number;
  note: string | null;
  ref: { type: string; id: string; label: string | null; link: string | null } | null;
  createdAt: string;
}

const PAGE = 20;

const inr = (n: number) => formatINR(Math.abs(Number(n) || 0));
const when = (iso: string) => formatISTDateTime(iso, { year: true });

// "Today" / "Yesterday" / "12 Nov 2026" headings, so a long history reads by day (India time).
const dayLabel = (iso: string) => {
  const day = formatISTDate(iso, { year: true });
  if (!day) return '';
  if (day === formatISTDate(new Date(), { year: true })) return 'Today';
  if (day === formatISTDate(new Date(Date.now() - 86400000), { year: true })) return 'Yesterday';
  return day;
};

// Server-supplied links are only followed when they point at a screen the app has.
const ALLOWED_LINK_PREFIXES = ['/tracking/', '/campus-events/', '/rentals/', '/auto-ride/', '/pg/', '/mega-basket', '/wallet-history', '/rewards', '/(tabs)'];
const safeLink = (link: string | null | undefined) =>
  typeof link === 'string' && ALLOWED_LINK_PREFIXES.some((p) => link.startsWith(p)) ? link : null;

export default function WalletHistoryScreen() {
  // Real status-bar inset, never less than the old fixed padding (utils/useTopInset)
  const topPad = useTopInset(36, Platform.OS === 'web' ? 12 : 44); // same top as the Others hub
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const d = useDietLight();
  const { user } = useAuth();
  const [rows, setRows] = useState<WalletTx[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const load = useCallback(async (p: number) => {
    try {
      const res = await apiFetch(`${ENDPOINTS.walletTransactions}?page=${p}&limit=${PAGE}`);
      const data = await readJson(res);
      if (!res.ok) throw new Error((data && typeof data.message === 'string' && data.message) || 'Could not load your wallet history.');
      if (!mounted.current) return;
      const list: WalletTx[] = Array.isArray(data?.transactions) ? data.transactions : [];
      setRows((cur) => (p === 1 ? list : [...cur, ...list.filter((x) => !cur.some((c) => c.id === x.id))]));
      setBalance(typeof data?.balance === 'number' ? data.balance : null);
      setHasMore(!!data?.hasMore);
      setPage(p);
      setError(null);
    } catch (e: any) {
      if (!mounted.current) return;
      setError(e instanceof TypeError ? NETWORK_ERROR_MESSAGE : e?.message || 'Could not load your wallet history.');
    }
  }, []);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    load(1).finally(() => mounted.current && setLoading(false));
  }, [user, load]);

  const onRefresh = async () => { setRefreshing(true); await load(1); if (mounted.current) setRefreshing(false); };
  const onEnd = async () => {
    if (!hasMore || loadingMore || loading) return;
    setLoadingMore(true);
    await load(page + 1);
    if (mounted.current) setLoadingMore(false);
  };

  // Owner, 10 Nov 2026: the app's one diet look (was the Deals purple): diet page, white cards, the diet accent;
  // the balance hero is an accent fill deep enough for white text in both themes.
  const stt = isDark ? STATUS.dark : STATUS.light;
  const fill = isDark ? mixHex(d.acc, '#000000', 0.45) : d.acc;
  const dp = {
    solid: fill,
    ink: d.acc,
    tint: isDark ? mixHex(d.card, d.acc, 0.16) : d.soft,
    heroA: fill,
    heroB: isDark ? mixHex(d.acc, '#000000', 0.6) : mixHex(d.acc, '#000000', 0.22),
    card: d.card,
    hair: isDark ? d.edge : d.line,
    bg: d.page,
  };
  // Credit / debit in contrast-safe green and red (WCAG AA on white and on dark cards).
  const GREEN = stt.success;
  const RED = stt.error;
  const shadow = othersShadow(isDark);
  const shownBalance = balance !== null ? balance : (typeof (user as any)?.walletBalance === 'number' ? (user as any).walletBalance : null);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile' as any));

  const renderItem = ({ item, index }: { item: WalletTx; index: number }) => {
    const credit = item.amount >= 0;
    const link = safeLink(item.ref && item.ref.link);
    const day = dayLabel(item.createdAt);
    const showDay = !!day && (index === 0 || dayLabel(rows[index - 1]?.createdAt) !== day);
    return (
      <FadeInUp index={index}>
      {showDay ? <Text style={[s.dayHead, { color: colors.textSecondary }]} accessibilityRole="header">{day}</Text> : null}
      <View style={[s.row, shadow, { backgroundColor: dp.card, borderColor: dp.hair }]} accessible accessibilityLabel={`${item.label}, ${credit ? 'added' : 'paid'} ${inr(item.amount)}, ${when(item.createdAt)}, balance after ${inr(item.balanceAfter)}`}>
        <View style={[s.badge, { backgroundColor: credit ? stt.successTint : stt.errorTint }]}>
          <Ionicons name={credit ? 'arrow-down' : 'arrow-up'} size={18} color={credit ? GREEN : RED} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.label, { color: colors.text }]} numberOfLines={2}>{item.label}</Text>
          <Text style={[s.meta, { color: colors.textSecondary }]}>{when(item.createdAt)}</Text>
          {item.note ? <Text style={[s.meta, { color: colors.textSecondary, fontStyle: 'italic' }]} numberOfLines={2}>{item.note}</Text> : null}
          {item.ref && item.ref.label ? (
            link ? (
              <PressScale style={[s.linkPill, { backgroundColor: dp.tint }]} onPress={() => router.push(link as any)} accessibilityRole="link" accessibilityLabel={`Open ${item.ref.label}`} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
                <Text style={[s.link, { color: dp.ink }]} numberOfLines={1}>{item.ref.label}</Text>
                <Ionicons name="chevron-forward" size={12} color={dp.ink} />
              </PressScale>
            ) : <Text style={[s.meta, { color: colors.textSecondary }]} numberOfLines={1}>{item.ref.label}</Text>
          ) : null}
        </View>
        <View style={s.amountCol}>
          <Text style={[s.amount, { color: credit ? GREEN : RED }]}>{credit ? '+' : '−'}{inr(item.amount)}</Text>
          <Text style={[s.kind, { color: credit ? GREEN : RED }]}>{credit ? 'Added' : 'Paid'}</Text>
          <Text style={[s.meta, s.tabular, { color: colors.textSecondary }]}>Bal. {inr(item.balanceAfter)}</Text>
        </View>
      </View>
      </FadeInUp>
    );
  };

  const header = (
    <View>
      <LinearGradient colors={[dp.heroA, dp.heroB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, shadow]}>
        <View style={s.heroTop}>
          <View style={s.heroIcon}>
            <Ionicons name="wallet-outline" size={22} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.heroLabel}>ZenWe Wallet balance</Text>
            <Text
              style={s.heroValue}
              numberOfLines={1}
              adjustsFontSizeToFit
              accessibilityLabel={shownBalance !== null ? `Balance ${inr(shownBalance)}` : 'Balance not available'}
            >
              {shownBalance !== null ? inr(shownBalance) : '—'}
            </Text>
          </View>
        </View>
        <View style={s.heroPillRow}>
          <View style={s.heroPill}>
            <Ionicons name="lock-closed-outline" size={11} color="#FFFFFF" />
            <Text style={s.heroPillText}>Order credit only</Text>
          </View>
          <View style={s.heroPill}>
            <Ionicons name="return-down-back-outline" size={11} color="#FFFFFF" />
            <Text style={s.heroPillText}>Refunds land here</Text>
          </View>
        </View>
      </LinearGradient>
      <View style={[s.note, { backgroundColor: dp.tint }]}>
        <Ionicons name="information-circle-outline" size={18} color={dp.ink} />
        <Text style={[s.noteText, { color: colors.text }]}>Your wallet is credit for orders: refunds land here and wallet payments leave from here. It cannot be withdrawn or sent to others.</Text>
      </View>
      <View style={s.sectionRow}>
        <View style={[s.sectionBar, { backgroundColor: d.acc }]} />
        <Text style={[s.section, { color: isDark ? colors.text : d.dk }]} accessibilityRole="header">Recent activity</Text>
      </View>
    </View>
  );

  const footer = loadingMore ? (
    <ActivityIndicator color={dp.solid} style={{ marginTop: 12 }} accessibilityLabel="Loading more activity" />
  ) : error ? (
    <PressScale style={[s.footerRetry, { borderColor: RED }]} onPress={hasMore ? onEnd : onRefresh}accessibilityRole="button" accessibilityLabel={`${error} Try again`}>
      <Ionicons name="refresh" size={14} color={RED} />
      <Text style={[s.meta, { color: RED, marginTop: 0, fontWeight: '600' }]} numberOfLines={2}>{error} Tap to try again.</Text>
    </PressScale>
  ) : rows.length > 0 && !hasMore ? (
    <View style={s.endRow}>
      <View style={[s.endLine, { backgroundColor: dp.hair }]} />
      <Text style={[s.endText, { color: colors.textSecondary }]}>That's all your wallet activity</Text>
      <View style={[s.endLine, { backgroundColor: dp.hair }]} />
    </View>
  ) : null;

  return (
    <View style={[s.container, { paddingTop: topPad, backgroundColor: dp.bg }]}>
      <View style={s.header}>
        <PressScale style={[s.backBtn, shadow, { backgroundColor: dp.card, borderColor: dp.hair }]} onPress={goBack} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </PressScale>
        <View style={{ flex: 1 }}>
          <Text style={[s.kicker, { color: d.acc }]}>Refunds & payments</Text>
          <Text style={[s.title, { color: colors.text }]} accessibilityRole="header">My wallet</Text>
        </View>
      </View>

      {!user ? (
        <View style={s.stateWrap}>
          <StateCard kind="signin" section="deals" title="Sign in to see your wallet" message="Your balance and every refund or payment show here." actionLabel="Sign in" onAction={() => router.push('/login' as any)} />
        </View>
      ) : loading ? (
        <View style={s.stateWrap}><SkeletonList count={1} height={112} /><SkeletonList count={4} height={76} style={{ marginTop: 24 }} hint={false} /></View>
      ) : error && rows.length === 0 ? (
        <View style={s.stateWrap}>
          <StateCard kind="error" section="deals" title="Could not load your wallet" message={error} actionLabel="Try again"
            onAction={() => { setLoading(true); load(1).finally(() => mounted.current && setLoading(false)); }} />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48, gap: 10 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={dp.solid} colors={[dp.solid]} />}
          onEndReached={onEnd}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <View style={[s.empty, shadow, { backgroundColor: dp.card, borderColor: dp.hair }]}>
              <View style={[s.emptyIcon, { backgroundColor: dp.tint }]}>
                <Ionicons name="receipt-outline" size={24} color={dp.ink} />
              </View>
              <Text style={[s.emptyTitle, { color: colors.text }]}>No wallet activity yet</Text>
              <Text style={[s.emptyText, { color: colors.textSecondary }]}>Refunds and wallet payments will show here.</Text>
            </View>
          }
          ListFooterComponent={footer}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, maxWidth: 600, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12, gap: 12 },
  backBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 0.2 },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.2 },
  hero: { padding: 18, borderRadius: 22, marginTop: 4 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  heroLabel: { color: 'rgba(255,255,255,0.88)', fontSize: 13, fontWeight: '600' },
  heroValue: { color: '#FFFFFF', fontSize: 30, fontWeight: '800', marginTop: 2, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  heroPillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 },
  heroPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)' },
  heroPillText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 14, marginTop: 12 },
  noteText: { flex: 1, fontSize: 13, fontWeight: '400', lineHeight: 19 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 24, marginBottom: 4 },
  sectionBar: { width: 4, height: 18, borderRadius: 2 },
  section: { fontSize: 17, fontWeight: '800' },
  dayHead: { fontSize: 12, fontWeight: '700', letterSpacing: 0.3, marginTop: 10, marginBottom: 8, marginLeft: 4 },
  stateWrap: { paddingHorizontal: 16, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1 },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  meta: { fontSize: 12, fontWeight: '400', marginTop: 2 },
  tabular: { fontVariant: ['tabular-nums'] },
  linkPill: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, marginTop: 6 },
  link: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  amountCol: { alignItems: 'flex-end', maxWidth: '38%' },
  amount: { fontSize: 15.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  kind: { fontSize: 11, fontWeight: '700', marginTop: 1 },
  empty: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20, borderRadius: 18, borderWidth: 1 },
  emptyIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '800' },
  emptyText: { fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 4 },
  footerRetry: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, alignSelf: 'center', marginTop: 12, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1, maxWidth: '100%' },
  endRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  endLine: { flex: 1, height: StyleSheet.hairlineWidth },
  endText: { fontSize: 12, fontWeight: '600' },
});
