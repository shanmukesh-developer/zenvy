/**
 * Tech & repairs v2 · service details (board "Service Details"): the catalogue photo, title, the real price with
 * its caption from the booking form ("Starting price", "Inspection charge", "Estimate"), what happens after booking,
 * the description, three trust points from the current flow, then the device / brand / model the booking form asks
 * for (repairs only), other services from the same partner, and a sticky price + "Book now".
 * Book opens the existing ServiceBookingSheet at this service with the brand, model and device filled in; the
 * server prices the booking. No add-ons: the price list has none (one booking books one catalogue service).
 * Route: app/services/[shelf]/[id].tsx.
 */
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatINR } from '../../utils/format';
import { resolveServiceForm, type Answers, type ChoiceField } from '../services/serviceForms';
import { deviceOfForm } from '../services/serviceFlow';
import { TV, RADIUS, W, shadow, hexA } from './servicesV2Theme';
import { BarIcon, FadeIn, Press, StateBlock, TopBar } from './ServicesV2Kit';
import { ItemPhoto, Thumb } from './ServicesV2Rows';
import { IArrowRight, ICash, ICheck, IChevronRight, IClipboard, IClock, IHouse, IInfo, IReceipt, IRuler, IStore, ITag, IX } from './ServicesV2Icons';
import { SHELF_META, SHELF_TRUST, detailPath, priceLine, shelfPath, useShelf, type ServiceShelf, type TrustIcon } from './servicesV2Data';
import { useServicesV2Booking } from './useServicesV2Booking';
import { openMyBookings } from './ServicesV2List';
import { themedSheet } from '../../utils/themeNow';

const TRUST_ICON: Record<TrustIcon, React.ComponentType<any>> = { house: IHouse, tag: ITag, cash: ICash, ruler: IRuler, clipboard: IClipboard };

/** Brand chips: the brands the catalogue descriptions name, plus Other (the model is typed). */
const LAPTOP_BRANDS = ['Lenovo', 'HP', 'Dell', 'Asus', 'Acer', 'Apple', 'Other'];
const PHONE_BRANDS = ['Samsung', 'Apple', 'OnePlus', 'Redmi', 'Vivo', 'Oppo', 'Realme', 'Other'];

function Chips({ items, value, onPick, label }: { items: { value: string; label: string }[]; value: string; onPick: (v: string) => void; label: string }) {
  return (
    <View style={d.chips} accessibilityLabel={label} accessibilityRole="radiogroup">
      {items.map((o) => {
        const on = o.value === value;
        return (
          <Press key={o.value} onPress={() => onPick(on ? '' : o.value)} selected={on} label={o.label} hint={on ? 'Tap again to clear' : undefined} style={[d.chip, on ? [d.chipOn, shadow(1, TV.accent)] : null]} scaleTo={0.95}>
            {on ? <ICheck size={14} color="#FFFFFF" strokeWidth={2.2} /> : null}
            <Text style={[d.chipText, on ? { color: '#FFFFFF', fontWeight: W.title } : null]} numberOfLines={1}>{o.label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

/** Block title with the ZenWe 4px accent bar (same signature as the section heads). */
function BlockTitle({ children, style }: { children: string; style?: any }) {
  return (
    <View style={[d.blockHead, style]}>
      <View style={d.blockBar} />
      <Text style={d.blockTitle} accessibilityRole="header">{children}</Text>
    </View>
  );
}

export default function ServicesV2Detail({ shelf, id }: { shelf: ServiceShelf; id: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { items, status, retry, reload } = useShelf(shelf);
  const { book, sheet } = useServicesV2Booking(shelf, items, () => reload('silent'));
  const item = items.find((i) => i.id === id) || null;
  const form = useMemo(() => resolveServiceForm(shelf, item?.name || ''), [shelf, item?.name]);
  const fixedDevice = deviceOfForm(form);
  const deviceField = form.fields.find((f) => f.key === 'device' && f.kind === 'choice') as ChoiceField | undefined;
  const asksBrand = form.fields.some((f) => f.key === 'brandModel');

  const [device, setDevice] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [modelFocus, setModelFocus] = useState(false);
  const dev = fixedDevice || device;
  const brands = dev === 'Laptop' ? LAPTOP_BRANDS : dev === 'Phone' ? PHONE_BRANDS : [];

  const others = useMemo(() => items.filter((i) => i.id !== id && i.inStock && (!item || i.storeId === item.storeId)).slice(0, 3), [items, id, item]);

  if (!item) {
    return (
      <View style={{ flex: 1, backgroundColor: TV.page }}>
        <TopBar title="Service details" sub={SHELF_META[shelf].title} />
        <View style={{ paddingTop: 16 }}>
          {status === 'loading' ? (
            // Same shape as the page that is coming: photo, title, price.
            <View style={{ paddingHorizontal: 16 }} accessible accessibilityRole="progressbar" accessibilityLabel="Loading the service" accessibilityState={{ busy: true }}>
              <View style={[d.skel, { height: 200, borderRadius: RADIUS.xl }]} />
              <View style={[d.skel, { height: 20, width: '70%', marginTop: 18 }]} />
              <View style={[d.skel, { height: 14, width: '40%', marginTop: 10 }]} />
              <View style={[d.skel, { height: 64, marginTop: 16, borderRadius: RADIUS.md, backgroundColor: TV.accentSoft }]} />
            </View>
          ) : status !== 'ready' ? (
            <StateBlock kind={status === 'offline' ? 'offline' : status === 'waking' ? 'waking' : 'error'} action="Try again" onAction={retry} />
          ) : (
            <StateBlock kind="empty" title="This service is not listed any more" body="It may have been removed by the partner. See the other services instead." action={`Open ${SHELF_META[shelf].tile}`} onAction={() => router.replace(shelfPath(shelf) as any)} />
          )}
        </View>
      </View>
    );
  }

  const price = priceLine(shelf, item);
  const caption = form.priceLabel;
  // The caption already says "Inspection charge" / "Visit charge"; keep only unit notes ("per kg", "per piece").
  const unit = price.note && price.note !== 'inspection' && price.note !== 'visit' ? price.note : null;
  const paused = !item.inStock;
  // The payment fact the shelf already promises ("Pay after repair", "Pay on delivery", "Cash on delivery").
  const payLine = SHELF_TRUST[shelf].find((t) => t.icon === 'cash')?.text || null;

  const prefill = (): Answers => {
    const a: Answers = {};
    if (deviceField && device) a.device = device;
    const bm = [brand && brand !== 'Other' ? brand : '', model.trim()].filter(Boolean).join(' ');
    if (asksBrand && bm) a.brandModel = bm;
    return a;
  };

  return (
    <View style={{ flex: 1, backgroundColor: TV.page }}>
      <TopBar title="Service details" sub={SHELF_META[shelf].title} right={<BarIcon onPress={() => openMyBookings(router)} label="My service bookings"><IReceipt size={21} color={TV.onBand} strokeWidth={1.7} /></BarIcon>} />
      <ScrollView contentContainerStyle={{ paddingTop: 14, paddingBottom: 120 + insets.bottom }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <FadeIn>
          <View style={[d.photo, shadow(2)]}>
            <ItemPhoto shelf={shelf} item={item} maxWidth={560} />
            {/* Soft foot shade so the photo sits on the page instead of ending in a hard edge. */}
            <LinearGradient colors={[hexA('#000000', 0), hexA('#000000', 0.18)]} locations={[0.6, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
            {paused ? (
              <View style={d.tag}>
                <IClock size={13} color="#FFFFFF" strokeWidth={2} />
                <Text style={d.tagText}>Paused for now</Text>
              </View>
            ) : null}
          </View>
        </FadeIn>

        <FadeIn index={1} style={d.pad}>
          <View style={d.kindPill}><Text style={d.kindText} numberOfLines={1}>{SHELF_META[shelf].tile}</Text></View>
          <Text style={d.title} accessibilityRole="header">{item.name}</Text>
          <View style={d.priceCard} accessible accessibilityLabel={`${caption}, ${price.main}${unit ? ` ${unit}` : ''}`}>
            <View style={d.priceBar} />
            <Text style={d.caption}>{caption}</Text>
            <Text style={d.price}>{price.main}{unit ? <Text style={d.note}> {unit}</Text> : null}</Text>
          </View>
          {item.rating ? <Text style={d.rating}>{item.rating.toFixed(1)} from {item.ratingCount} {item.ratingCount === 1 ? 'review' : 'reviews'}</Text> : null}
          <View style={d.how}>
            <IInfo size={16} color={TV.accent} strokeWidth={1.8} />
            <Text style={d.howText}>{form.howItWorks}</Text>
          </View>
          {item.desc ? (
            <>
              <Text style={d.descHead}>About this service</Text>
              <Text style={d.desc}>{item.desc}</Text>
            </>
          ) : null}
          {item.storeName ? (
            <View style={d.store}>
              <View style={d.storeIcon}><IStore size={14} color={TV.accentDeep} strokeWidth={1.8} /></View>
              <Text style={d.storeText} numberOfLines={1}>By <Text style={{ color: TV.ink2, fontWeight: W.label }}>{item.storeName}</Text></Text>
            </View>
          ) : null}
        </FadeIn>

        <View style={d.trust}>
          {SHELF_TRUST[shelf].map((t, i) => {
            const Icon = TRUST_ICON[t.icon];
            return (
              <FadeIn key={t.text} index={i + 2} style={{ flex: 1 }}>
                <View style={[d.trustItem, shadow(1)]}>
                  <View style={d.trustIcon}><Icon size={17} color={TV.accent} strokeWidth={1.7} /></View>
                  <Text style={d.trustText} numberOfLines={2}>{t.text}</Text>
                </View>
              </FadeIn>
            );
          })}
        </View>

        {deviceField ? (
          <View style={d.block}>
            <BlockTitle>Select device</BlockTitle>
            <Chips label="Device" items={deviceField.options.map((o) => ({ value: o.value, label: o.label }))} value={device} onPick={(v) => { setDevice(v); setBrand(''); }} />
          </View>
        ) : null}

        {asksBrand ? (
          <View style={d.block}>
            {brands.length ? (
              <>
                <BlockTitle>Select device brand</BlockTitle>
                <Chips label="Device brand" items={brands.map((b) => ({ value: b, label: b }))} value={brand} onPick={setBrand} />
              </>
            ) : null}
            <BlockTitle style={brands.length ? { marginTop: 18 } : null}>Device model</BlockTitle>
            <View style={[d.input, modelFocus ? d.inputFocus : null]}>
              <TextInput
                value={model}
                onChangeText={setModel}
                onFocus={() => setModelFocus(true)}
                onBlur={() => setModelFocus(false)}
                placeholder={brand && brand !== 'Other' ? `${brand} model name or number` : dev === 'Phone' ? 'Brand and model, e.g. Redmi Note 12 Pro' : 'Brand and model, e.g. HP Pavilion 15'}
                placeholderTextColor={TV.faint}
                selectionColor={TV.accent}
                cursorColor={TV.accent}
                maxLength={60}
                autoCapitalize="words"
                autoCorrect={false}
                returnKeyType="done"
                style={d.inputText}
                accessibilityLabel="Device model"
              />
              {model ? (
                <Press onPress={() => setModel('')} label="Clear device model" style={d.inputClear} scaleTo={0.9}>
                  <IX size={16} color={TV.sub} strokeWidth={2} />
                </Press>
              ) : null}
            </View>
            <Text style={d.helper}>{dev === 'Phone' ? 'Find it in Settings, About phone.' : 'The exact model is on the sticker under the laptop.'} You can change it in the next step.</Text>
          </View>
        ) : null}

        {others.length ? (
          <View style={[d.block, { paddingHorizontal: 0 }]}>
            <BlockTitle style={{ paddingHorizontal: 16 }}>{`More from ${item.storeName || 'this partner'}`}</BlockTitle>
            <View style={{ gap: 8 }}>
              {others.map((o, i) => {
                const pl = priceLine(shelf, o);
                return (
                  <FadeIn key={o.id} index={i}>
                    <Press onPress={() => router.replace(detailPath(shelf, o.id) as any)} label={`${o.name}, ${pl.main}${pl.note ? ` ${pl.note}` : ''}`} hint="Opens this service" style={[d.other, shadow(1)]} scaleTo={0.985}>
                      <Thumb shelf={shelf} item={o} size={52} height={52} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={d.otherName} numberOfLines={1}>{o.name}</Text>
                        <Text style={d.otherPrice} numberOfLines={1}>{pl.main}{pl.note ? <Text style={d.otherNote}> {pl.note}</Text> : null}</Text>
                      </View>
                      <IChevronRight size={18} color={TV.faint} strokeWidth={1.8} />
                    </Press>
                  </FadeIn>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={[d.bar, { paddingBottom: 12 + insets.bottom }, shadow(3)]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={d.barCaption} numberOfLines={1}>{caption}</Text>
          <Text style={d.barPrice} numberOfLines={1}>{formatINR(item.price)}{unit ? <Text style={d.note}> {unit}</Text> : null}</Text>
          {payLine && !paused ? <Text style={d.barPay} numberOfLines={1}>{payLine}</Text> : null}
        </View>
        <Press onPress={() => book(item, prefill())} label={paused ? `${item.name} is paused` : `Book now, ${item.name}`} hint={paused ? 'Not taking bookings right now' : 'Opens the booking steps'} style={[d.book, paused ? d.bookPaused : shadow(2, TV.accent)]} scaleTo={0.96} haptic={!paused}>
          {paused ? null : <LinearGradient colors={[TV.go[0], TV.go[2]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
          <Text style={[d.bookText, paused ? { color: TV.sub } : null]}>{paused ? 'Paused' : 'Book now'}</Text>
          {paused ? null : <IArrowRight size={17} color="#FFFFFF" strokeWidth={2} />}
        </Press>
      </View>
      {sheet}
    </View>
  );
}

const d = themedSheet(() => ({
  photo: { marginHorizontal: 16, height: 200, borderRadius: RADIUS.xl, overflow: 'hidden', backgroundColor: TV.plate },
  tag: { position: 'absolute', left: 12, top: 12, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: 'rgba(18,12,14,0.72)' },
  tagText: { color: '#FFFFFF', fontSize: 12, fontWeight: W.label },
  pad: { paddingHorizontal: 16, marginTop: 16 },
  kindPill: { alignSelf: 'flex-start', paddingHorizontal: 10, height: 24, borderRadius: RADIUS.pill, backgroundColor: TV.accentSoft, justifyContent: 'center', marginBottom: 8 },
  kindText: { fontSize: 11.5, color: TV.accentDeep, fontWeight: W.title, letterSpacing: 0.2 },
  title: { fontSize: 20, lineHeight: 26, color: TV.ink, fontWeight: W.title, letterSpacing: -0.2 },
  priceCard: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingVertical: 10, paddingRight: 14, paddingLeft: 0, borderRadius: RADIUS.md, backgroundColor: TV.card, borderWidth: StyleSheet.hairlineWidth, borderColor: TV.line, overflow: 'hidden' },
  priceBar: { width: 4, alignSelf: 'stretch', backgroundColor: TV.accent, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  caption: { flex: 1, fontSize: 13, color: TV.sub },
  price: { fontSize: 18, color: TV.accentDeep, fontWeight: W.title, fontVariant: ['tabular-nums'] },
  note: { fontSize: 12.5, color: TV.sub, fontWeight: W.body },
  rating: { fontSize: 13, color: TV.ink2, marginTop: 6 },
  how: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 12, padding: 12, borderRadius: RADIUS.md, backgroundColor: TV.accentSoft, borderWidth: StyleSheet.hairlineWidth, borderColor: TV.accentLine },
  howText: { flex: 1, fontSize: 13, lineHeight: 18.5, color: TV.ink2 },
  descHead: { fontSize: 13, color: TV.ink, fontWeight: W.title, marginTop: 16 },
  desc: { fontSize: 14, lineHeight: 21, color: TV.ink2, marginTop: 4 },
  store: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  storeIcon: { width: 26, height: 26, borderRadius: 13, backgroundColor: TV.plate, alignItems: 'center', justifyContent: 'center' },
  storeText: { fontSize: 12.5, color: TV.sub, flexShrink: 1 },
  trust: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginTop: 18 },
  trustItem: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 6, borderRadius: RADIUS.md, backgroundColor: TV.card, borderWidth: StyleSheet.hairlineWidth, borderColor: TV.line },
  trustIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: TV.accentSoft, alignItems: 'center', justifyContent: 'center' },
  trustText: { fontSize: 11.5, lineHeight: 15, color: TV.ink2, fontWeight: W.label, textAlign: 'center' },
  block: { paddingHorizontal: 16, marginTop: 24 },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  blockBar: { width: 4, height: 16, borderRadius: 2, backgroundColor: TV.accent },
  blockTitle: { fontSize: 15, color: TV.ink, fontWeight: W.title },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', gap: 5, height: 36, paddingHorizontal: 15, borderRadius: RADIUS.pill, backgroundColor: TV.card, borderWidth: 1, borderColor: TV.line, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: TV.accent, borderColor: TV.accent, paddingLeft: 11 },
  chipText: { fontSize: 13, color: TV.ink2, fontWeight: W.label },
  input: { flexDirection: 'row', alignItems: 'center', height: 48, borderRadius: RADIUS.md, backgroundColor: TV.card, borderWidth: 1, borderColor: TV.line, paddingLeft: 14, paddingRight: 4 },
  inputFocus: { borderColor: TV.accent, borderWidth: 1.5 },
  inputText: { flex: 1, fontSize: 14.5, color: TV.ink, paddingVertical: 8, minWidth: 0 },
  inputClear: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  helper: { fontSize: 12, color: TV.sub, marginTop: 6, lineHeight: 16 },
  other: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, paddingRight: 12, borderRadius: RADIUS.md, backgroundColor: TV.card, marginHorizontal: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: TV.line },
  otherName: { fontSize: 13.5, color: TV.ink, fontWeight: W.label },
  otherPrice: { fontSize: 12.5, color: TV.accentDeep, fontWeight: W.title, marginTop: 2 },
  otherNote: { color: TV.sub, fontWeight: W.body },
  skel: { borderRadius: 8, backgroundColor: TV.lineSoft },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12, paddingHorizontal: 16, backgroundColor: TV.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: StyleSheet.hairlineWidth, borderColor: TV.line },
  barCaption: { fontSize: 12, color: TV.sub },
  barPrice: { fontSize: 18, color: TV.ink, fontWeight: W.title, marginTop: 1, fontVariant: ['tabular-nums'] },
  barPay: { fontSize: 11.5, color: TV.green, fontWeight: W.label, marginTop: 1 },
  book: { flexDirection: 'row', gap: 6, height: 48, minWidth: 140, paddingHorizontal: 22, borderRadius: 24, backgroundColor: TV.accent, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  bookPaused: { backgroundColor: TV.lineSoft, borderWidth: 1, borderColor: TV.line },
  bookText: { color: '#FFFFFF', fontSize: 15, fontWeight: W.title, letterSpacing: 0.2 },
}));
