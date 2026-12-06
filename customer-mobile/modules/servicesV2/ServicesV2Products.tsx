/**
 * Tech & repairs v2 · product list (board "Hostel Essentials" / "Electronics & Accessories"): navy bar with back and
 * search, the hero, filter chips worked out from the real products, one row per catalogue product with its price
 * (and the server's struck-through price when it sends one) and "Add" / a stepper for the campus store basket, and
 * the basket bar. Route: app/category/[id].tsx for mattresses (Room essentials) and electronics (Chargers & gadgets).
 */
import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NightClosureBanner from '../../components/NightClosureBanner';
import FssaiLine from '../../components/FssaiLine';
import { formatClock, plural } from '../../utils/format';
import { TV, RADIUS, W } from './servicesV2Theme';
import { BarIcon, BasketBar, ChipRow, FadeIn, HeroCard, Press, SearchField, SkeletonRows, StateBlock, TopBar } from './ServicesV2Kit';
import { ProductRow } from './ServicesV2Rows';
import { IClock, ISearch, IBag, IPackage, IX } from './ServicesV2Icons';
import { SHELF_HERO } from './servicesV2Art';
import { SHELF_META, chipsFor, matchesQuery, storeTakesOrders, useShelf, type ProductShelf } from './servicesV2Data';
import { useStoreBasket } from './useStoreBasket';
import { themedSheet } from '../../utils/themeNow';

export default function ServicesV2Products({ shelf }: { shelf: ProductShelf }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const meta = SHELF_META[shelf];
  const { items, stores, status, refreshing, reload, retry } = useShelf(shelf);
  const basket = useStoreBasket();
  const [chip, setChip] = useState('all');
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');

  const chips = useMemo(() => chipsFor(shelf, items), [shelf, items]);
  const chipItems = useMemo(() => chips.map((c) => ({ key: c.key, label: c.label, count: items.filter(c.test).length })), [chips, items]);
  const active = chips.find((c) => c.key === chip) || chips[0];
  // In-stock products first, sold-out ones after (catalogue order kept inside each group).
  const shown = useMemo(() => {
    const hits = items.filter((i) => active.test(i) && matchesQuery(i, q));
    return [...hits.filter((i) => i.inStock), ...hits.filter((i) => !i.inStock)];
  }, [items, active, q]);
  const closedStore = useMemo(() => Object.values(stores).find((s) => !storeTakesOrders(s) && !s.campusClosed) || null, [stores]);
  const opens = closedStore?.opensAt && /^\d{1,2}:\d{2}$/.test(closedStore.opensAt) ? formatClock(closedStore.opensAt) : null;
  const filtered = active.key !== 'all' || !!q.trim();
  const openBasket = () => router.push('/(tabs)/basket?basket=store' as any);
  const closeSearch = () => { setSearching(false); setQ(''); };

  return (
    <View style={{ flex: 1, backgroundColor: TV.page }}>
      <TopBar
        title={meta.title}
        right={(
          <>
            <BarIcon onPress={() => (searching ? closeSearch() : setSearching(true))} label={searching ? 'Close search' : `Search ${meta.title}`}>
              {searching ? <IX size={21} color={TV.onBand} strokeWidth={1.7} /> : <ISearch size={21} color={TV.onBand} strokeWidth={1.7} />}
            </BarIcon>
            <BarIcon onPress={openBasket} label="Groceries basket" badge={basket.count}><IBag size={21} color={TV.onBand} strokeWidth={1.7} /></BarIcon>
          </>
        )}
      >
        {searching ? <SearchField value={q} onChange={setQ} placeholder={`Search ${meta.tile.toLowerCase()} by name`} autoFocus onClose={closeSearch} style={{ marginTop: 6 }} /> : null}
      </TopBar>

      <ScrollView
        contentContainerStyle={{ paddingTop: 14, paddingBottom: (basket.count > 0 ? 110 : 40) + insets.bottom }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => reload('refresh')} tintColor={TV.accent} colors={[TV.accent]} />}
      >
        <FadeIn><HeroCard photo={SHELF_HERO[shelf]} title={meta.heroTitle} line={meta.heroLine} /></FadeIn>

        <NightClosureBanner style={{ marginTop: 12, marginBottom: 0 }} />
        {closedStore ? (
          <FadeIn index={1}>
            <View style={p.closed} accessible accessibilityRole="alert">
              <View style={p.closedIcon}><IClock size={16} color={TV.amber} strokeWidth={1.9} /></View>
              <Text style={p.closedText}>{closedStore.closedReason || `${closedStore.name || 'This store'} is closed${opens ? ` and opens at ${opens}` : ''}. You can browse now and order when it opens.`}</Text>
            </View>
          </FadeIn>
        ) : null}

        <ChipRow items={chipItems} active={active.key} onSelect={setChip} style={{ marginTop: 16 }} />

        {status === 'loading' && !items.length ? (
          <View style={{ marginTop: 16 }}><SkeletonRows /></View>
        ) : status !== 'ready' && !items.length ? (
          <StateBlock kind={status === 'offline' ? 'offline' : status === 'waking' ? 'waking' : 'error'} action="Try again" onAction={retry} style={{ marginTop: 16 }} />
        ) : !items.length ? (
          <StateBlock kind="empty" icon={IPackage} title="Nothing on this shelf yet" body="The campus store adds new items often. Pull down to refresh." style={{ marginTop: 16 }} />
        ) : !shown.length ? (
          <StateBlock kind="search" title={q.trim() ? `No results for “${q.trim()}”` : `No ${active.label.toLowerCase()} items right now`} body={q.trim() ? 'Check the spelling or try a shorter word.' : 'Pick another filter to see more.'} action={q.trim() ? 'Clear search' : 'Show all'} onAction={() => (q.trim() ? setQ('') : setChip('all'))} style={{ marginTop: 16 }} />
        ) : (
          <>
            <View style={p.countRow}>
              <Text style={p.count} accessibilityLiveRegion="polite">
                {plural(shown.length, 'item')}{active.key !== 'all' ? <Text style={p.countFilter}> · {active.label}</Text> : null}
              </Text>
              {filtered ? (
                <Press onPress={() => { setChip('all'); setQ(''); }} label="Clear filters" style={p.clear} scaleTo={0.95}>
                  <Text style={p.clearText}>Clear</Text>
                </Press>
              ) : null}
            </View>
            <View style={{ gap: 10 }}>
              {shown.map((it, i) => {
                const line = basket.lineFor(it.id);
                const store = stores[it.storeId];
                return (
                  <FadeIn key={it.id} index={i}>
                    <ProductRow
                      shelf={shelf}
                      item={it}
                      qty={line?.quantity || 0}
                      storeClosed={!storeTakesOrders(store)}
                      onOpen={() => router.push(`/products/${it.id}` as any)}
                      onAdd={() => basket.add(it, store, meta.title)}
                      onMinus={() => line && basket.setQty(line.cartKey, line.quantity - 1)}
                      onPlus={() => line && basket.setQty(line.cartKey, line.quantity + 1)}
                    />
                  </FadeIn>
                );
              })}
            </View>
            <View style={{ paddingTop: 14 }}>
              {/* FSSAI line only when the server sends a licence number (these shelves are not food). */}
              {Object.values(stores).filter((st) => st.fssaiLicenseNumber).map((st) => (
                <FssaiLine storePage key={st.id} number={st.fssaiLicenseNumber} storeName={Object.keys(stores).length > 1 ? st.name || undefined : undefined} color={TV.faint} style={{ textAlign: 'center', marginTop: 2 }} />
              ))}
            </View>
          </>
        )}
      </ScrollView>

      <BasketBar count={basket.count} total={basket.total} onPress={openBasket} />
    </View>
  );
}

const p = themedSheet(() => ({
  closed: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: RADIUS.md, backgroundColor: TV.amberSoft, borderWidth: 1, borderColor: 'rgba(167,101,16,0.18)' },
  closedIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: TV.card, alignItems: 'center', justifyContent: 'center' },
  closedText: { flex: 1, fontSize: 13, lineHeight: 18, color: TV.ink2, fontWeight: W.body },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 18, paddingRight: 10, marginTop: 12, marginBottom: 6, minHeight: 32 },
  count: { fontSize: 12.5, color: TV.sub, fontWeight: W.label },
  countFilter: { color: TV.accentDeep },
  clear: { minHeight: 32, paddingHorizontal: 8, justifyContent: 'center' },
  clearText: { fontSize: 12.5, color: TV.accent, fontWeight: W.title },
}));
