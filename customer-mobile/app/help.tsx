import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, LayoutAnimation, UIManager } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useDietLight } from '../components/local/dietLightTheme';
import { HELP_FAQ } from '../constants/helpFaq';
import { useTopInset } from '../utils/useTopInset';
import { useSWRJson } from '../utils/swrCache';
import { PressScale, useReducedMotion } from '../modules/others/motion';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type IconName = keyof typeof Ionicons.glyphMap;
// An icon per FAQ section title (falls back to a plain help icon for any new section).
const SECTION_ICON: Record<string, IconName> = {
  Ordering: 'bag-handle-outline',
  'Payments and Wallet': 'wallet-outline',
  Delivery: 'bicycle-outline',
  'Cancellations and refunds': 'return-down-back-outline',
  'Local, Groceries and Services': 'basket-outline',
  Campus: 'school-outline',
  'Account and notifications': 'person-circle-outline',
  'Contact us': 'mail-outline',
};

/** Help & FAQ: short answers from constants/helpFaq.ts, then a way to reach support. */
export default function HelpScreen() {
  // Real status-bar inset, never less than the old fixed padding (utils/useTopInset)
  const topPad = useTopInset();
  const router = useRouter();
  const { isDark, colors } = useTheme();
  const d = useDietLight();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState<string | null>(null);
  // The Campus answers point at the Campus button on Home, which is hidden while the admins have Campus switched off
  // (GET /api/config/sections campus.live; until its launch after Sankranti, 3 Nov 2026): hide them meanwhile.
  const sectionsSWR = useSWRJson<{ sections?: Record<string, { live?: boolean }> }>('/api/config/sections', { freshMs: 0 });
  const campusOff = sectionsSWR.data?.sections?.campus?.live === false;
  const faq = campusOff ? HELP_FAQ.filter((section) => section.title !== 'Campus') : HELP_FAQ;

  // Owner, 10 Nov 2026: the app's one diet look (light band header, diet page, white cards, the diet accent).
  const bg = d.page;
  const cardBg = d.card;
  const txt = colors.text;
  const txtSec = colors.textSecondary;
  const hair = isDark ? d.edge : d.line;
  const accent = d.acc;

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile' as any));
  const toggle = (key: string) => {
    // Smooth open / close of the answer; skipped when the phone asks for reduced motion.
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(200, 'easeInEaseOut', 'opacity'));
    setOpen((cur) => (cur === key ? null : key));
  };

  return (
    <View style={[s.container, { paddingTop: topPad, backgroundColor: d.top }]}>
      <View style={[s.header, { backgroundColor: d.top }]}>
        <TouchableOpacity style={[s.backBtn, { borderColor: d.line, backgroundColor: d.card }]} onPress={goBack} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={20} color={d.dk} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[s.kicker, { color: accent }]}>Quick answers</Text>
          <Text style={[s.title, { color: d.dk }]} accessibilityRole="header">Help and FAQ</Text>
        </View>
      </View>

      <ScrollView style={{ backgroundColor: bg }} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <Text style={[s.intro, { color: txtSec }]}>Tap a question to see the answer. Order problems are fastest through a support ticket.</Text>

        {faq.map((section) => (
          <View key={section.title} style={s.section}>
            <View style={s.sectionHead}>
              <View style={[s.sectionBar, { backgroundColor: accent }]} />
              <Ionicons name={SECTION_ICON[section.title] || 'help-circle-outline'} size={16} color={accent} />
              <Text style={[s.sectionTitle, { color: isDark ? txt : d.dk }]} accessibilityRole="header">{section.title}</Text>
            </View>
            <View style={[s.card, { backgroundColor: cardBg, borderColor: hair }]}>
              {section.items.map((item, i) => {
                const key = `${section.title}:${i}`;
                const expanded = open === key;
                return (
                  <View key={key} style={[i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: hair }, expanded && { backgroundColor: d.soft }]}>
                    <TouchableOpacity
                      style={s.qRow}
                      onPress={() => toggle(key)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityState={{ expanded }}
                      accessibilityLabel={item.q}
                      accessibilityHint={expanded ? 'Hides the answer' : 'Shows the answer'}
                    >
                      <Text style={[s.q, { color: expanded ? accent : txt }]}>{item.q}</Text>
                      <View style={[s.chevWell, { backgroundColor: expanded ? accent : d.soft }]}>
                        <Ionicons name={expanded ? 'remove' : 'add'} size={15} color={expanded ? d.onAcc : accent} />
                      </View>
                    </TouchableOpacity>
                    {expanded && <Text selectable style={[s.a, { color: txt }]}>{item.a}</Text>}
                  </View>
                );
              })}
            </View>
          </View>
        ))}

        <View style={[s.helpCard, { backgroundColor: cardBg, borderColor: hair }]}>
          <View style={[s.helpIcon, { backgroundColor: d.soft }]}>
            <Ionicons name="help-buoy-outline" size={22} color={accent} />
          </View>
          <Text style={[s.helpTitle, { color: txt }]}>Still need help?</Text>
          <Text style={[s.helpText, { color: txtSec }]}>Raise a ticket in the Support centre and follow the replies there.</Text>
          <PressScale
            style={[s.supportBtn, { backgroundColor: accent }]}
            onPress={() => router.push('/support' as any)}
            accessibilityRole="button"
            accessibilityLabel="Open the Support centre"
          >
            <Ionicons name="chatbubbles-outline" size={17} color={d.onAcc} />
            <Text style={[s.supportText, { color: d.onAcc }]}>Open the Support centre</Text>
          </PressScale>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, paddingTop: Platform.OS === 'android' ? 40 : 50, maxWidth: 600, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 16 },
  backBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.2 },
  scroll: { padding: 16, paddingBottom: 60 },
  intro: { fontSize: 13, lineHeight: 19, marginBottom: 16, marginHorizontal: 2 },
  section: { marginBottom: 20 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  sectionBar: { width: 4, height: 18, borderRadius: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  card: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  qRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14, minHeight: 52 },
  q: { flex: 1, fontSize: 14, fontWeight: '700', lineHeight: 20 },
  chevWell: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  a: { fontSize: 13.5, lineHeight: 21, paddingHorizontal: 14, paddingBottom: 16, marginTop: -4 },
  helpCard: { marginTop: 4, borderRadius: 20, borderWidth: 1, padding: 18, alignItems: 'center' },
  helpIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  helpTitle: { fontSize: 16, fontWeight: '800' },
  helpText: { fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 4, marginBottom: 14 },
  supportBtn: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', minHeight: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  supportText: { fontSize: 14.5, fontWeight: '800' },
});
