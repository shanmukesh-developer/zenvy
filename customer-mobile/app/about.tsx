/**
 * About ZenWe (owner, 24 Nov 2026): replaces the old "About" popup. Information about the app only - what ZenWe does,
 * where it delivers, how to reach us (the support email, for help, promotions and collaborations), the version and the
 * policies. No personal details of anyone (no developer / founder name, no phone numbers) anywhere in it.
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import Clipboard from '@react-native-clipboard/clipboard';
import * as Haptics from 'expo-haptics';
import { useDietLight } from '../components/local/dietLightTheme';
import { useTopInset } from '../utils/useTopInset';
import ZenvBadge from '../components/ZenvBadge';
import { appVersionText } from '../components/ProfileSettingsSection';
import { ZENWE_SUPPORT_EMAIL, zenweMailto } from '../constants/api';
import { openLegal, type LegalPage } from '../utils/legal';
import { PressScale } from '../modules/others/motion';

type IconName = keyof typeof Ionicons.glyphMap;

const OFFERS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'restaurant-outline', title: 'Food', text: 'Meals from campus restaurants, tiffins and fast food, delivered in fixed evening slots.' },
  { icon: 'basket-outline', title: 'Groceries & fruits', text: 'Daily needs and fresh fruit from nearby stores.' },
  { icon: 'shirt-outline', title: 'Laundry', text: 'Wash, dry clean and ironing, picked up from your room.' },
  { icon: 'bicycle-outline', title: 'Co-Ride', text: 'Share bike and car rides or a shared auto with other students.' },
];

const PLACES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'school-outline', title: 'SRM University AP', text: 'Delivered to your hostel block.' },
  { icon: 'school-outline', title: 'Amrita University', text: 'Delivered at the Amrita main gate.' },
];

const POLICIES: { key: LegalPage; label: string; icon: IconName }[] = [
  { key: 'terms', label: 'Terms of Service', icon: 'document-text-outline' },
  { key: 'privacy', label: 'Privacy Policy', icon: 'shield-checkmark-outline' },
  { key: 'refunds', label: 'Refunds & cancellations', icon: 'return-down-back-outline' },
];

const PACKAGE = (Constants.expoConfig as any)?.android?.package || 'com.srm.hostelbites';

export default function AboutScreen() {
  const router = useRouter();
  const d = useDietLight();
  const topPad = useTopInset();
  const hair = d.isDark ? d.edge : d.line;
  const cardLift = d.isDark
    ? { shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 }
    : { shadowColor: d.dk, shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 };

  const back = () => { if (router.canGoBack()) router.back(); else router.replace('/(tabs)' as any); };
  const email = () => {
    Linking.openURL(zenweMailto('Hello ZenWe')).catch(() => Alert.alert('Could not open your email app', `Write to us at ${ZENWE_SUPPORT_EMAIL}.`));
  };
  const copyEmail = () => {
    Clipboard.setString(ZENWE_SUPPORT_EMAIL);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    Alert.alert('Email copied', ZENWE_SUPPORT_EMAIL);
  };
  const openPlay = () => {
    Linking.openURL(`market://details?id=${PACKAGE}`)
      .catch(() => Linking.openURL(`https://play.google.com/store/apps/details?id=${PACKAGE}`).catch(() => {}));
  };

  const card = [st.card, { backgroundColor: d.card, borderColor: hair }, cardLift];
  const Row = ({ icon, title, text, last }: { icon: IconName; title: string; text: string; last?: boolean }) => (
    <View style={[st.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: hair }]} accessible accessibilityLabel={`${title}. ${text}`}>
      <View style={[st.iconWell, { backgroundColor: d.soft }]}><Ionicons name={icon} size={18} color={d.acc} /></View>
      <View style={{ flex: 1 }}>
        <Text style={[st.rowTitle, { color: d.dk }]}>{title}</Text>
        <Text style={[st.rowText, { color: d.muteInk }]}>{text}</Text>
      </View>
    </View>
  );
  const Section = ({ label }: { label: string }) => (
    <View style={st.sectionRow}>
      <View style={[st.sectionBar, { backgroundColor: d.acc }]} />
      <Text style={[st.section, { color: d.dk }]} accessibilityRole="header">{label}</Text>
    </View>
  );

  return (
    <View style={[st.container, { paddingTop: topPad, backgroundColor: d.top }]}>
      <View style={[st.header, { backgroundColor: d.top }]}>
        <TouchableOpacity style={[st.backBtn, { borderColor: d.line, backgroundColor: d.card }]} onPress={back} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={20} color={d.dk} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[st.kicker, { color: d.acc }]}>Version & info</Text>
          <Text style={[st.title, { color: d.dk }]} accessibilityRole="header">About ZenWe</Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1, backgroundColor: d.page }} contentContainerStyle={st.body} showsVerticalScrollIndicator={false}>
        <View style={st.brand} accessible accessibilityRole="header" accessibilityLabel="ZenWe. Food, groceries, laundry and rides for students, delivered on campus.">
          <View style={[st.halo, { backgroundColor: d.soft, borderColor: hair }]}>
            <ZenvBadge size={72} />
          </View>
          <Text style={[st.wordmark, { color: d.dk }]}>Zen<Text style={{ color: d.acc }}>We</Text></Text>
          <Text style={[st.tagline, { color: d.muteInk }]}>Food, groceries, laundry and rides for students, delivered on campus.</Text>
          <View style={[st.versionPill, { backgroundColor: d.card, borderColor: hair }]}>
            <Ionicons name="pricetag-outline" size={12} color={d.acc} />
            <Text style={[st.versionPillText, { color: d.dk }]}>Version {appVersionText()}</Text>
          </View>
        </View>

        <Section label="What we do" />
        <View style={card}>
          {OFFERS.map((o, i) => <Row key={o.title} {...o} last={i === OFFERS.length - 1} />)}
        </View>

        <Section label="Campuses we deliver to" />
        <View style={card}>
          {PLACES.map((p, i) => <Row key={p.title} {...p} last={i === PLACES.length - 1} />)}
        </View>

        {/* Owner, 6 Dec 2026: "the creator evaru ani oka section cheyu, Kunjam ani add cheyu". */}
        <Section label="The creator" />
        <View style={card}>
          <Row icon="person-outline" title="Kunjam" text="Creator of ZenWe" last />
        </View>

        <Section label="Contact us" />
        <View style={[card, { padding: 16 }]}>
          <Text style={[st.rowText, { color: d.muteInk, marginTop: 0, marginBottom: 14 }]}>
            For help with an order, raise a ticket in Help & support. For anything else, including promotions and
            collaborations, email us.
          </Text>
          <PressScale onPress={email} style={[st.emailBtn, { backgroundColor: d.acc }]} accessibilityRole="button" accessibilityLabel={`Email ZenWe at ${ZENWE_SUPPORT_EMAIL}`}>
            <Ionicons name="mail-outline" size={17} color={d.onAcc} />
            <Text style={[st.emailBtnText, { color: d.onAcc }]}>Email us</Text>
          </PressScale>
          <TouchableOpacity onPress={copyEmail} style={[st.emailRow, { backgroundColor: d.soft }]} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`Copy the email address ${ZENWE_SUPPORT_EMAIL}`}>
            <Text selectable style={[st.email, { color: d.dk }]} numberOfLines={1}>{ZENWE_SUPPORT_EMAIL}</Text>
            <Ionicons name="copy-outline" size={15} color={d.acc} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/support' as any)} style={[st.linkRow, { borderColor: d.acc }]} accessibilityRole="link" accessibilityLabel="Open Help and support">
            <Ionicons name="help-buoy-outline" size={16} color={d.acc} />
            <Text style={[st.link, { color: d.acc }]}>Help & support</Text>
          </TouchableOpacity>
        </View>

        <Section label="App" />
        <View style={card}>
          <TouchableOpacity onPress={openPlay} activeOpacity={0.7} style={[st.row, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: hair }]} accessibilityRole="button" accessibilityLabel={`Version ${appVersionText()}`} accessibilityHint="Opens ZenWe on Google Play to check for updates">
            <View style={[st.iconWell, { backgroundColor: d.soft }]}><Ionicons name="logo-google-playstore" size={17} color={d.acc} /></View>
            <View style={{ flex: 1 }}>
              <Text style={[st.rowTitle, { color: d.dk }]}>Version {appVersionText()}</Text>
              <Text style={[st.rowText, { color: d.muteInk }]}>Check Google Play for updates</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={d.muteInk} />
          </TouchableOpacity>
          {POLICIES.map((p, i) => (
            <TouchableOpacity key={p.key} onPress={() => openLegal(p.key)} activeOpacity={0.7} style={[st.row, i < POLICIES.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: hair }]} accessibilityRole="link" accessibilityLabel={`Open ${p.label}`}>
              <View style={[st.iconWell, { backgroundColor: d.soft }]}><Ionicons name={p.icon} size={18} color={d.acc} /></View>
              <Text style={[st.rowTitle, { color: d.dk, flex: 1 }]}>{p.label}</Text>
              <Ionicons name="open-outline" size={15} color={d.muteInk} />
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[st.footer, { color: d.muteInk }]}>ZenWe · Version {appVersionText()}</Text>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, maxWidth: 600, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 16 },
  backBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  title: { fontSize: 20, fontWeight: '900', letterSpacing: -0.2 },
  body: { padding: 16, paddingBottom: 48 },
  brand: { alignItems: 'center', marginTop: 8, marginBottom: 8 },
  halo: { width: 104, height: 104, borderRadius: 52, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  wordmark: { fontSize: 32, fontWeight: '900', marginTop: 12, letterSpacing: -0.3 },
  tagline: { fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 6, marginHorizontal: 16, maxWidth: 320 },
  versionPill: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 12, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  versionPillText: { fontSize: 12, fontWeight: '700' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22, marginBottom: 10 },
  sectionBar: { width: 4, height: 18, borderRadius: 2 },
  section: { fontSize: 15, fontWeight: '900' },
  card: { borderRadius: 18, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 58 },
  iconWell: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 14, fontWeight: '800' },
  rowText: { fontSize: 12.5, lineHeight: 18, marginTop: 2 },
  emailBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 999 },
  emailBtnText: { fontSize: 14.5, fontWeight: '800' },
  emailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12 },
  email: { flexShrink: 1, fontSize: 13, fontWeight: '700' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', marginTop: 14, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  link: { fontSize: 13, fontWeight: '800' },
  footer: { fontSize: 12, textAlign: 'center', marginTop: 28 },
});
