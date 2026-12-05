/**
 * Tech & repairs v2 · search (the home header's search): one box over every shelf of the section (repairs,
 * tailoring, laundry, room essentials, chargers & gadgets), results grouped by shelf. Services open their details
 * ("Book" opens the booking flow), products open the product page or go into the campus store basket.
 * Route: app/services/search.tsx.
 */
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TV, W } from './servicesV2Theme';
import { BasketBar, FadeIn, Press, SearchField, SectionHead, SkeletonRows, StateBlock, TopBar } from './ServicesV2Kit';
import { ProductRow, ServiceRow } from './ServicesV2Rows';
import { ISearch } from './ServicesV2Icons';
import { SHELF_META, detailPath, matchesQuery, shelfPath, storeTakesOrders, useShelf, type ProductShelf, type ServiceShelf } from './servicesV2Data';
import { useServicesV2Booking } from './useServicesV2Booking';
import { useStoreBasket } from './useStoreBasket';
import { plural } from '../../utils/format';
import { themedSheet } from '../../utils/themeNow';
import { servicesTitle, useLaunchSections } from '../../utils/launchSections';


type Shelf = ReturnType<typeof useShelf>;

function ServiceGroup({ shelf, data, q }: { shelf: ServiceShelf; data: Shelf; q: string }) {
  const router = useRouter();
  const { book, sheet } = useServicesV2Booking(shelf, data.items, () => data.reload('silent'));
  const hits = useMemo(() => {
    const all = q.trim() ? data.items.filter((i) => matchesQuery(i, q)) : [];
    return [...all.filter((i) => i.inStock), ...all.filter((i) => !i.inStock)];
  }, [data.items, q]);
  const multi = new Set(data.items.map((i) => i.storeName)).size > 1;
  return (
    <>
      {hits.length ? (
        <View style={{ marginTop: 22 }}>
          <SectionHead title={SHELF_META[shelf].title} sub={plural(hits.length, 'match', 'matches')} link="See all" onLink={() => router.push(shelfPath(shelf) as any)} />
          <View style={{ gap: 10 }}>
            {hits.map((it, i) => (
              <FadeIn key={it.id} index={i}><ServiceRow shelf={shelf} item={it} showStore={multi} onOpen={() => router.push(detailPath(shelf, it.id) as any)} onBook={() => book(it)} /></FadeIn>
            ))}
          </View>
        </View>
      ) : null}
      {sheet}
    </>
  );
}

function ProductGroup({ shelf, data, q }: { shelf: ProductShelf; data: Shelf; q: string }) {
  const router = useRouter();
  const basket = useStoreBasket();
  const hits = useMemo(() => {
    const all = q.trim() ? data.items.filter((i) => matchesQuery(i, q)) : [];
    return [...all.filter((i) => i.inStock), ...all.filter((i) => !i.inStock)];
  }, [data.items, q]);
  if (!hits.length) return null;
  return (
    <View style={{ marginTop: 22 }}>
      <SectionHead title={SHELF_META[shelf].title} sub={plural(hits.length, 'match', 'matches')} link="See all" onLink={() => router.push(shelfPath(shelf) as any)} />
      <View style={{ gap: 10 }}>
        {hits.map((it, i) => {
          const line = basket.lineFor(it.id);
          const store = data.stores[it.storeId];
          return (
            <FadeIn key={it.id} index={i}>
              <ProductRow shelf={shelf} item={it} qty={line?.quantity || 0} storeClosed={!storeTakesOrders(store)}
                onOpen={() => router.push(`/products/${it.id}` as any)} onAdd={() => basket.add(it, store, SHELF_META[shelf].title)}
                onMinus={() => line && basket.setQty(line.cartKey, line.quantity - 1)} onPlus={() => line && basket.setQty(line.cartKey, line.quantity + 1)} />
            </FadeIn>
          );
        })}
      </View>
    </View>
  );
}

function SuggestChips({ items, onPick }: { items: string[]; onPick: (t: string) => void }) {
  return (
    <View style={s.suggest}>
      {items.map((t) => (
        <Press key={t} onPress={() => onPick(t)} label={`Search ${t}`} style={s.sChip} scaleTo={0.95}>
          <ISearch size={13} color={TV.accent} strokeWidth={2} />
          <Text style={s.sChipText} numberOfLines={1}>{t}</Text>
        </Press>
      ))}
    </View>
  );
}

export default function ServicesV2Search() {
  const insets = useSafeAreaInsets();
  const basket = useStoreBasket();
  const router = useRouter();
  const [q, setQ] = useState('');
  const repairs = useShelf('repairs');
  const tailoring = useShelf('tailoring');
  const laundry = useShelf('laundry');
  const room = useShelf('mattresses');
  const gadgets = useShelf('electronics');
  // Laundry-only launch (owner, 24 Nov 2026; utils/launchSections): only the laundry shelf is searched and shown.
  const { laundryOnly } = useLaunchSections();
  const all = laundryOnly ? [laundry] : [repairs, tailoring, laundry, room, gadgets];
  const loading = all.some((d) => d.status === 'loading');
  // "Try" chips from what is really listed (the fixed Screen / Jeans / Mattress... found nothing with no partners
  // yet): a few short item names; no chips at all while nothing is listed.
  const suggest = (() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const d of all) for (const i of d.items) {
      const n = String(i.name || '').trim();
      if (!n || n.length > 18 || seen.has(n.toLowerCase())) continue;
      seen.add(n.toLowerCase());
      out.push(n);
      if (out.length >= 6) return out;
    }
    return out;
  })();
  const nothingListed = !loading && all.every((d) => d.items.length === 0);
  // Every shelf failed to load and nothing is cached: say so instead of "Coming soon".
  const allFailed = !loading && nothingListed && all.every((d) => d.status !== 'ready');
  const allOffline = allFailed && all.some((d) => d.status === 'offline');
  const hitCount = q.trim() ? all.reduce((n, d) => n + d.items.filter((i) => matchesQuery(i, q)).length, 0) : 0;
  const any = hitCount > 0;
  const retryAll = () => all.forEach((d) => d.retry());
  return (
    <View style={{ flex: 1, backgroundColor: TV.page }}>
      <TopBar title={`Search ${servicesTitle(laundryOnly)}`}>
        <SearchField value={q} onChange={setQ} placeholder={laundryOnly ? 'Search laundry, dry cleaning, ironing' : 'Search repairs, tailoring, laundry, gadgets'} autoFocus style={{ marginTop: 6 }} />
      </TopBar>
      <ScrollView contentContainerStyle={{ paddingBottom: (basket.count > 0 ? 110 : 40) + insets.bottom }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
        {q.trim() && any ? (
          <Text style={s.summary} accessibilityLiveRegion="polite">{plural(hitCount, 'result')} for “{q.trim()}”</Text>
        ) : null}
        {allFailed ? (
          <StateBlock kind={allOffline ? 'offline' : 'error'} title={allOffline ? 'You are offline' : 'Could not load services'} action="Try again" onAction={retryAll} style={{ marginTop: 18 }} />
        ) : !q.trim() && nothingListed ? (
          <StateBlock kind="empty" title="Coming soon to your campus" body={laundryOnly ? 'Laundry, dry cleaning and ironing will be bookable here as partners join.' : 'Repairs, tailoring, laundry and gadgets will be bookable here as partners join.'} style={{ marginTop: 18 }} />
        ) : !q.trim() && suggest.length > 0 ? (
          <FadeIn style={{ paddingHorizontal: 16, marginTop: 20 }}>
            <Text style={s.hint}>Try searching for</Text>
            <SuggestChips items={suggest} onPick={setQ} />
          </FadeIn>
        ) : !q.trim() && loading ? (
          <View style={{ marginTop: 18 }}><SkeletonRows count={3} /></View>
        ) : null}
        {laundryOnly ? null : <ServiceGroup shelf="repairs" data={repairs} q={q} />}
        {laundryOnly ? null : <ServiceGroup shelf="tailoring" data={tailoring} q={q} />}
        <ServiceGroup shelf="laundry" data={laundry} q={q} />
        {laundryOnly ? null : <ProductGroup shelf="mattresses" data={room} q={q} />}
        {laundryOnly ? null : <ProductGroup shelf="electronics" data={gadgets} q={q} />}
        {q.trim() && !any && loading ? (
          <View style={{ marginTop: 18 }}><SkeletonRows count={2} /></View>
        ) : null}
        {q.trim() && !any && !loading ? (
          <StateBlock kind="search" title={`No results for “${q.trim()}”`} body={suggest.length ? 'Check the spelling, or try one of these:' : 'Check the spelling or try a shorter word.'} action="Clear search" onAction={() => setQ('')} style={{ marginTop: 18 }}>
            {suggest.length ? <View style={{ marginTop: 12, alignSelf: 'stretch' }}><SuggestChips items={suggest.slice(0, 4)} onPick={setQ} /></View> : null}
          </StateBlock>
        ) : null}
      </ScrollView>
      <BasketBar count={basket.count} total={basket.total} onPress={() => router.push('/(tabs)/basket?basket=store' as any)} />
    </View>
  );
}

const s = themedSheet(() => ({
  hint: { fontSize: 13, color: TV.sub, marginBottom: 10, fontWeight: W.label },
  summary: { fontSize: 12.5, color: TV.sub, fontWeight: W.label, paddingHorizontal: 18, marginTop: 14 },
  suggest: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-start' },
  sChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, maxWidth: '100%', paddingHorizontal: 14, borderRadius: 18, backgroundColor: TV.card, borderWidth: 1, borderColor: TV.line },
  sChipText: { flexShrink: 1, fontSize: 13, color: TV.ink2, fontWeight: W.label },
}));
