/**
 * Tech & repairs v2 kit: the shared pieces of every screen.
 *   Press        press-scale tappable (web-safe role)       TopBar      navy bar: back, title, line, actions
 *   SearchField  white search input (inner screens)          ChipRow     filter chips (no motion)
 *   HeroCard     navy card over a photo, with trust points   SectionHead title + optional link
 *   StateBlock   empty / offline / error / waking (static)   SkeletonRows still placeholders (no pulse)
 *   BookPill     the small "Book" / "Add" button              Stepper     − qty + for basket lines
 *   BasketBar    the campus store basket bar
 * Motion: only FadeIn (one-time fade and rise on mount) and the press scale. Nothing loops.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type ImageSourcePropType, type Insets, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale, FadeInUp } from '../others/motion';
import { BUTTON_ROLE } from '../../utils/pressRole';
import { useTopInset } from '../../utils/useTopInset';
import { formatINR, plural } from '../../utils/format';
import { TV, RADIUS, W, shadow, hexA } from './servicesV2Theme';
import { IArrowLeft, ICash, IClipboard, ICloudOff, IHouse, IMinus, IPlus, IRuler, ISearch, ITag, IWifiOff, IX, IBag, IChevronRight, IClock } from './ServicesV2Icons';
import type { TrustIcon } from './servicesV2Data';
import { themedSheet } from '../../utils/themeNow';

export const FadeIn = FadeInUp;

/** Responsive page width (360 / 390 / 430 phones; tablets centre a 560 column). */
export const usePageW = () => Math.min(useWindowDimensions().width, 560);

const HIT: Insets = { top: 6, bottom: 6, left: 6, right: 6 };

export function Press({ onPress, label, style, children, scaleTo = 0.97, disabled, hint, selected, hitSlop, haptic }: {
  onPress?: () => void; label: string; style?: StyleProp<ViewStyle>; children: React.ReactNode; scaleTo?: number; disabled?: boolean; hint?: string;
  /** Chips and radios: read out as "selected" instead of baking it into the label. */
  selected?: boolean; hitSlop?: Insets; haptic?: boolean;
}) {
  const state = disabled || selected !== undefined ? { disabled: !!disabled, ...(selected !== undefined ? { selected } : null) } : undefined;
  return (
    <PressScale onPress={onPress} accessibilityRole={BUTTON_ROLE} accessibilityLabel={label} accessibilityHint={hint} accessibilityState={state} style={style} scaleTo={scaleTo} disabled={disabled} hitSlop={hitSlop} haptic={haptic}>
      {children}
    </PressScale>
  );
}

/** Back: history when there is some, otherwise the given fallback (the Tech & repairs home). */
export function useBack(fallback = '/(tabs)/services?tab=services') {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(fallback as any));
}

export function TopBar({ title, sub, right, onBack, children }: { title: string; sub?: string; right?: React.ReactNode; onBack?: () => void; children?: React.ReactNode }) {
  const top = useTopInset(36, 44);
  const back = useBack();
  return (
    <LinearGradient colors={[TV.header[0], TV.header[1], TV.header[2]]} start={{ x: 0, y: 0 }} end={{ x: 0.5, y: 1 }} style={[k.bar, { paddingTop: top, paddingBottom: children ? 14 : 10 }]}>
      <View style={k.barRow}>
        <Press onPress={onBack || back} label="Back" hint="Goes to the previous screen" style={k.barBtn} scaleTo={0.9} hitSlop={HIT}>
          <IArrowLeft size={22} color={TV.onBand} strokeWidth={1.7} />
        </Press>
        <View style={{ flex: 1, minWidth: 0, marginLeft: 2 }}>
          <Text style={k.barTitle} numberOfLines={1} accessibilityRole="header">{title}</Text>
          {sub ? <Text style={k.barSub} numberOfLines={1}>{sub}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </LinearGradient>
  );
}

export function BarIcon({ onPress, label, children, badge }: { onPress: () => void; label: string; children: React.ReactNode; badge?: number }) {
  return (
    <Press onPress={onPress} label={badge ? `${label}, ${plural(badge, 'item')}` : label} style={k.barBtn} scaleTo={0.9} hitSlop={HIT}>
      {children}
      {badge ? <View style={k.badge}><Text style={k.badgeText} numberOfLines={1}>{badge > 99 ? '99+' : badge}</Text></View> : null}
    </Press>
  );
}

export function SearchField({ value, onChange, placeholder, autoFocus, onClose, style }: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean; onClose?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[k.search, style]} accessibilityRole="search">
      <ISearch size={18} color={value ? TV.accent : TV.sub} strokeWidth={1.7} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={TV.faint}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        selectionColor={TV.accent}
        cursorColor={TV.accent}
        maxLength={60}
        style={k.searchInput}
        accessibilityLabel={placeholder}
      />
      {value || onClose ? (
        <Press onPress={() => (value ? onChange('') : onClose?.())} label={value ? 'Clear search' : 'Close search'} style={k.searchClear} scaleTo={0.9}>
          <View style={value ? k.clearDot : null}><IX size={value ? 14 : 17} color={value ? TV.card : TV.sub} strokeWidth={value ? 2.4 : 1.8} /></View>
        </Press>
      ) : null}
    </View>
  );
}

export function ChipRow({ items, active, onSelect, style }: { items: { key: string; label: string; count?: number }[]; active: string; onSelect: (k: string) => void; style?: StyleProp<ViewStyle> }) {
  if (items.length <= 1) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={k.chipRail} accessibilityRole="tablist">
      {items.map((c) => {
        const on = c.key === active;
        return (
          <Press key={c.key} onPress={() => onSelect(c.key)} selected={on} label={c.count !== undefined ? `${c.label}, ${plural(c.count, 'item')}` : c.label} style={[k.chip, on ? [k.chipOn, shadow(1, TV.accent)] : null]} scaleTo={0.96}>
            <Text style={[k.chipText, on ? { color: '#FFFFFF', fontWeight: W.title } : null]} numberOfLines={1}>{c.label}</Text>
            {c.count !== undefined ? (
              <View style={[k.chipCount, on ? k.chipCountOn : null]}><Text style={[k.chipCountText, on ? { color: '#FFFFFF' } : null]}>{c.count}</Text></View>
            ) : null}
          </Press>
        );
      })}
    </ScrollView>
  );
}

const TRUST_ICON: Record<TrustIcon, React.ComponentType<any>> = { house: IHouse, tag: ITag, cash: ICash, ruler: IRuler, clipboard: IClipboard };

/** Navy hero over a photo (photo on the right, text on the left), with up to three trust points along the bottom. */
export function HeroCard({ photo, title, line, trust, cta, onCta, photoPosition = 'center', style }: {
  photo: ImageSourcePropType; title: string; line: string; trust?: { icon: TrustIcon; text: string }[];
  cta?: string; onCta?: () => void; photoPosition?: 'center' | 'left' | 'right'; style?: StyleProp<ViewStyle>;
}) {
  const w = usePageW();
  const compact = w < 380;
  return (
    <View style={[k.hero, trust ? null : { minHeight: 148 }, shadow(2), style]}>
      <View style={k.heroPhoto}>
        <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={photoPosition} transition={180} accessibilityIgnoresInvertColors />
      </View>
      <LinearGradient colors={[TV.heroInk, TV.heroInk, hexA(TV.heroInk, 0.62), hexA(TV.heroInk, 0.12), hexA(TV.heroInk, 0)]} locations={[0, 0.37, 0.52, 0.76, 0.9]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      {trust ? <LinearGradient colors={[hexA(TV.heroInk, 0), hexA(TV.heroInk, 0.9)]} locations={[0.45, 0.92]} style={StyleSheet.absoluteFill} /> : null}
      <View style={{ padding: 16, paddingBottom: trust ? 10 : 16, maxWidth: compact ? '66%' : '62%' }}>
        <Text style={[k.heroTitle, compact ? { fontSize: 18, lineHeight: 23 } : null]} accessibilityRole="header" numberOfLines={3}>{title}</Text>
        <Text style={k.heroLine} numberOfLines={3}>{line}</Text>
        {cta && onCta ? (
          <Press onPress={onCta} label={cta} hint="Opens the list of services" style={[k.heroCta, shadow(1)]} scaleTo={0.95} haptic>
            <Text style={k.heroCtaText} numberOfLines={1}>{cta}</Text>
            <IChevronRight size={15} color={TV.accentDeep} strokeWidth={2} />
          </Press>
        ) : null}
      </View>
      {trust ? (
        <View style={k.trustRow} accessible accessibilityLabel={trust.map((t) => t.text).join(', ')}>
          {trust.map((t, i) => {
            const Icon = TRUST_ICON[t.icon];
            return (
              <View key={t.text} style={[k.trustItem, i > 0 ? k.trustSep : null]}>
                <View style={k.trustIcon}><Icon size={15} color={TV.onBand} strokeWidth={1.7} /></View>
                <Text style={k.trustText} numberOfLines={2}>{t.text}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** Section title with the ZenWe 4px brand bar (same signature as Home), an optional quiet line and a link. */
export function SectionHead({ title, sub, link, onLink, style }: { title: string; sub?: string; link?: string; onLink?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[k.secHead, style]}>
      <View style={k.secBar} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={k.secTitle} accessibilityRole="header" numberOfLines={1}>{title}</Text>
        {sub ? <Text style={k.secSub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {link && onLink ? (
        <Press onPress={onLink} label={`${link}, ${title}`} style={k.secLink} scaleTo={0.95} hitSlop={HIT}>
          <Text style={k.secLinkText}>{link}</Text>
          <IChevronRight size={14} color={TV.accent} strokeWidth={2} />
        </Press>
      ) : null}
    </View>
  );
}

export function BookPill({ label, onPress, a11y, muted }: { label: string; onPress: () => void; a11y: string; muted?: boolean }) {
  return (
    <Press onPress={onPress} label={a11y} hint={muted ? undefined : 'Opens the booking steps'} style={[k.pill, muted ? k.pillMuted : shadow(1, TV.accent)]} scaleTo={0.94} hitSlop={HIT}>
      {muted ? null : <LinearGradient colors={[TV.go[0], TV.go[2]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
      <Text style={[k.pillText, muted ? { color: TV.sub, fontWeight: W.label } : null]} numberOfLines={1}>{label}</Text>
    </Press>
  );
}

export function Stepper({ qty, name, onMinus, onPlus, atMax }: { qty: number; name: string; onMinus: () => void; onPlus: () => void; atMax?: boolean }) {
  return (
    <View style={[k.stepper, shadow(1, TV.accent)]}>
      {/* Same gradient as the Add pill, so Add turning into the stepper reads as one control. */}
      <LinearGradient colors={[TV.go[0], TV.go[2]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Press onPress={onMinus} label={qty <= 1 ? `Remove ${name} from the basket` : `Remove one ${name}`} style={k.stepBtn} scaleTo={0.9}><IMinus size={16} color="#FFFFFF" strokeWidth={2} /></Press>
      <Text style={k.stepQty} accessibilityLabel={`${qty} in basket`} accessibilityLiveRegion="polite">{qty}</Text>
      <Press onPress={atMax ? undefined : onPlus} disabled={atMax} label={atMax ? `${name}, most you can add` : `Add one more ${name}`} style={[k.stepBtn, atMax ? { opacity: 0.4 } : null]} scaleTo={0.9}><IPlus size={16} color="#FFFFFF" strokeWidth={2} /></Press>
    </View>
  );
}

export function BasketBar({ count, total, onPress }: { count: number; total: number; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  if (count <= 0) return null;
  return (
    <View style={[k.basketWrap, { bottom: 12 + insets.bottom }]} pointerEvents="box-none">
      <FadeIn distance={16}>
        <Press onPress={onPress} label={`${plural(count, 'item')} in the Groceries basket, ${formatINR(total)}. View basket.`} style={[k.basket, shadow(3)]} scaleTo={0.98}>
          <LinearGradient colors={[TV.go[1], TV.go[2]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={k.basketIcon}><IBag size={18} color="#FFFFFF" strokeWidth={1.7} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={k.basketCount} numberOfLines={1}>{plural(count, 'item')} · Campus store</Text>
            <Text style={k.basketTotal} numberOfLines={1}>{formatINR(total)}</Text>
          </View>
          <View style={k.basketGo}><Text style={k.basketGoText}>View basket</Text><IChevronRight size={15} color={TV.accentDeep} strokeWidth={2} /></View>
        </Press>
      </FadeIn>
    </View>
  );
}

type StateKind = 'empty' | 'offline' | 'error' | 'waking' | 'search';
export function StateBlock({ kind, title, body, action, onAction, icon: IconOverride, style, children }: { kind: StateKind; title?: string; body?: string; action?: string; onAction?: () => void; icon?: React.ComponentType<any>; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const Icon = IconOverride || (kind === 'offline' ? IWifiOff : kind === 'error' ? ICloudOff : kind === 'waking' ? IClock : ISearch);
  const t = title || (kind === 'offline' ? 'You are offline' : kind === 'error' ? 'Could not load this list' : kind === 'waking' ? 'Waking the server up' : 'Nothing here yet');
  const b = body || (kind === 'offline' ? 'Check your internet connection and try again.' : kind === 'error' ? 'The server is busy. Try again in a moment.' : kind === 'waking' ? 'This takes a few seconds the first time. Try again in a moment.' : '');
  // Problems (offline / error) wear amber, so they never look like an empty shelf.
  const trouble = kind === 'offline' || kind === 'error';
  return (
    <FadeIn style={[k.state, shadow(1), style]}>
      <View accessible accessibilityLiveRegion={trouble ? 'polite' : undefined} accessibilityLabel={b ? `${t}. ${b}` : t} style={{ alignItems: 'center' }}>
        <View style={[k.statePlate, trouble ? { backgroundColor: TV.amberSoft } : null]}><Icon size={24} color={trouble ? TV.amber : TV.accent} strokeWidth={1.6} /></View>
        <Text style={k.stateTitle}>{t}</Text>
        {b ? <Text style={k.stateBody}>{b}</Text> : null}
      </View>
      {children}
      {action && onAction ? (
        <Press onPress={onAction} label={action} style={[k.stateBtn, shadow(1, TV.accent)]} haptic><Text style={k.stateBtnText}>{action}</Text></Press>
      ) : null}
    </FadeIn>
  );
}

/** Still placeholder rows while a list loads (no pulse: the owner wants nothing that loops). Same shape as a real row. */
export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <View style={{ paddingHorizontal: 16, gap: 10 }} accessible accessibilityRole="progressbar" accessibilityLabel="Loading services" accessibilityState={{ busy: true }}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[k.skel, shadow(1), { opacity: 1 - i * 0.14 }]}>
          <View style={[k.skelBlock, { width: 84, height: 76, borderRadius: 12 }]} />
          <View style={{ flex: 1, gap: 8, alignSelf: 'stretch', justifyContent: 'center' }}>
            <View style={[k.skelBlock, { width: '72%', height: 13 }]} />
            <View style={[k.skelBlock, { width: '48%', height: 11 }]} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
              <View style={[k.skelBlock, { width: '30%', height: 13, backgroundColor: TV.accentSoft }]} />
              <View style={[k.skelBlock, { width: 72, height: 30, borderRadius: RADIUS.pill }]} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export const k = themedSheet(() => ({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: TV.onBandLine },
  barRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 6, paddingRight: 8, minHeight: 48 },
  barBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  barTitle: { color: TV.onBand, fontSize: 18, fontWeight: W.title, letterSpacing: -0.2, lineHeight: 23 },
  barSub: { color: TV.onBandSub, fontSize: 12, marginTop: 1, lineHeight: 16 },
  badge: { position: 'absolute', top: 5, right: 3, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: TV.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: TV.header[1] },
  badgeText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: W.display },
  search: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 46, borderRadius: 23, backgroundColor: TV.card, paddingLeft: 15, paddingRight: 4, marginHorizontal: 16, borderWidth: 1, borderColor: TV.line },
  searchInput: { flex: 1, fontSize: 14.5, color: TV.ink, paddingVertical: 8, minWidth: 0 },
  searchClear: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  clearDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: TV.faint, alignItems: 'center', justifyContent: 'center' },
  chipRail: { paddingHorizontal: 16, paddingVertical: 3, gap: 8 },
  chip: { flexDirection: 'row', gap: 6, height: 36, paddingHorizontal: 16, borderRadius: RADIUS.pill, backgroundColor: TV.card, borderWidth: 1, borderColor: TV.line, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: TV.accent, borderColor: TV.accent },
  chipText: { fontSize: 13, color: TV.ink2, fontWeight: W.label },
  chipCount: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: TV.plate, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
  chipCountOn: { backgroundColor: 'rgba(255,255,255,0.22)' },
  chipCountText: { fontSize: 11, color: TV.plateInk, fontWeight: W.title, fontVariant: ['tabular-nums'] },
  hero: { marginHorizontal: 16, borderRadius: RADIUS.xl, overflow: 'hidden', backgroundColor: TV.heroInk, minHeight: 168 },
  heroPhoto: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '64%' },
  heroTitle: { color: TV.onBand, fontSize: 19.5, lineHeight: 24, fontWeight: W.title, letterSpacing: -0.2 },
  heroLine: { color: TV.onBandSub, fontSize: 12.5, lineHeight: 17.5, marginTop: 6 },
  heroCta: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 12, height: 38, paddingHorizontal: 15, borderRadius: RADIUS.pill, backgroundColor: TV.card },
  heroCtaText: { color: TV.accentDeep, fontSize: 13, fontWeight: W.title, letterSpacing: 0.1 },
  trustRow: { flexDirection: 'row', marginTop: 'auto', paddingHorizontal: 8, paddingBottom: 12, paddingTop: 4 },
  trustItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 5 },
  trustSep: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: TV.onBandLine },
  trustIcon: { width: 26, height: 26, borderRadius: 13, backgroundColor: TV.onBandWell, borderWidth: StyleSheet.hairlineWidth, borderColor: TV.onBandLine, alignItems: 'center', justifyContent: 'center' },
  trustText: { flex: 1, color: TV.onBand, fontSize: 11, lineHeight: 14, fontWeight: W.label },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, marginBottom: 12 },
  secBar: { width: 4, alignSelf: 'stretch', minHeight: 20, borderRadius: 2, backgroundColor: TV.accent },
  secTitle: { fontSize: 17, fontWeight: W.title, color: TV.ink, letterSpacing: -0.2, lineHeight: 22 },
  secSub: { fontSize: 12, color: TV.sub, marginTop: 1, lineHeight: 16 },
  secLink: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 36, paddingLeft: 8 },
  secLinkText: { fontSize: 13, color: TV.accent, fontWeight: W.title },
  pill: { height: 34, minWidth: 72, paddingHorizontal: 14, borderRadius: 17, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  pillMuted: { backgroundColor: TV.lineSoft, borderWidth: 1, borderColor: TV.line },
  pillText: { color: '#FFFFFF', fontSize: 13, fontWeight: W.title, letterSpacing: 0.2 },
  stepper: { flexDirection: 'row', alignItems: 'center', height: 34, borderRadius: 17, backgroundColor: TV.accent, overflow: 'hidden' },
  stepBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  stepQty: { color: '#FFFFFF', fontSize: 14, fontWeight: W.title, minWidth: 18, textAlign: 'center', fontVariant: ['tabular-nums'] },
  basketWrap: { position: 'absolute', left: 16, right: 16 },
  basket: { minHeight: 62, borderRadius: 18, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  basketIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  basketCount: { color: TV.onDarkSub, fontSize: 12 },
  basketTotal: { color: '#FFFFFF', fontSize: 16, fontWeight: W.title, marginTop: 1, fontVariant: ['tabular-nums'] },
  basketGo: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: TV.card },
  basketGoText: { color: TV.accentDeep, fontSize: 13, fontWeight: W.title },
  state: { marginHorizontal: 16, padding: 22, borderRadius: RADIUS.lg, backgroundColor: TV.card, alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: TV.line },
  statePlate: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 12, backgroundColor: TV.accentSoft },
  stateTitle: { fontSize: 16, fontWeight: W.title, color: TV.ink, textAlign: 'center', lineHeight: 21 },
  stateBody: { fontSize: 13, color: TV.sub, textAlign: 'center', marginTop: 6, lineHeight: 19, maxWidth: 300 },
  stateBtn: { marginTop: 16, paddingHorizontal: 22, height: 42, borderRadius: RADIUS.pill, backgroundColor: TV.accent, alignItems: 'center', justifyContent: 'center' },
  stateBtnText: { fontSize: 13.5, color: '#FFFFFF', fontWeight: W.title },
  skel: { flexDirection: 'row', gap: 12, padding: 10, borderRadius: RADIUS.lg, backgroundColor: TV.card, alignItems: 'center' },
  skelBlock: { borderRadius: 6, backgroundColor: TV.lineSoft },
}));
