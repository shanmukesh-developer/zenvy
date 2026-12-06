// New Home pieces (owner, 13 Nov 2026), built from the approved prototype docs/prototypes/home-combined-2026-11-13
// (v69 + v72): deliver-to picker in the header, real-deals slideshow in the diet panel, round food-type icons,
// the live fire "Hot deals today" banner, the Hot deals grid and the "Restaurants near you" banner.
// Everything reads the live store list Home already loads (fields=summary: name, price, originalPrice, photo,
// category, dietType); nothing here is sample data.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Modal, TextInput, Dimensions, KeyboardAvoidingView, Platform, Image as RNImage, Animated, Easing } from 'react-native';
import ActivityIndicator from '../ZenLoader'; // ZenWe loader (bowl + steam) in place of the circular spinner
import { isReduceMotionOn } from '../../utils/reduceMotion';
import { SlideUpIn } from '../ZenMotion';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Canvas, Fill, Shader, ImageShader, Skia, useImage } from '@shopify/react-native-skia';
import { useSharedValue, useDerivedValue, useFrameCallback } from 'react-native-reanimated';
import { CachedImage } from '../SafeImage';
import { FoodMark, type HomeTheme } from './HomeRedesign2026';
import { useAuth } from '../../context/AuthContext';
import { useCampusHostelBlocks, saveHostelToProfile, cleanBlock, cleanRoom } from '../../utils/hostel';
import { useCollege, setCollege, isCollegeKey, AMRITA_DROP, type CollegeKey } from '../../utils/college';

const W = Dimensions.get('window').width;
const rupees = (v: number) => `₹${Math.round(v)}`;

// ─── Dishes ───────────────────────────────────────────────────────────────────
// slideImg (25 Nov 2026): the slideshow's floating image, a transparent cut-out drawn without a circle like the Groceries
// basket: the admin's own slideshow image, else the server-made cut-out (unless the admin chose the round photo), else null
// (the round photo is shown).
export type HomeDish = { id: string; name: string; price: number; orig: number | null; off: number; img: string; slideImg: string | null; store: string; storeId: string; logo: string | null; veg: boolean; category: string };

/** The slideshow's cut-out image for a summary menu item (see HomeDish.slideImg). */
export const slideImgOf = (m: any): string | null => {
  const own = typeof m?.slideshowImageUrl === 'string' && m.slideshowImageUrl ? m.slideshowImageUrl : null;
  if (own) return own;
  const cut = typeof m?.cutoutUrl === 'string' && m.cutoutUrl ? m.cutoutUrl : null;
  return cut && m?.slideshowRoundPhoto !== true ? cut : null;
};

/** The store's own diet tag (dietType veg / nonveg / egg); egg counts as non-veg. */
export const dishIsVeg = (m: any): boolean => {
  const d = String(m?.dietType || '').toLowerCase();
  if (d) return d === 'veg';
  return m?.isVegetarian === true;
};

/** Every available dish with a photo, from the live store list (summary menus). */
export function dishesFrom(restaurants: any[]): HomeDish[] {
  const out: HomeDish[] = [];
  for (const r of restaurants || []) {
    if (!r || r.isActive === false || r.isTestData) continue;
    const storeId = String(r.id || r._id || '');
    for (const m of r.menu || []) {
      if (!m || m.isAvailable === false || !m.imageUrl || !(Number(m.price) > 0)) continue;
      const price = Number(m.price);
      const orig = Number(m.originalPrice) > price ? Number(m.originalPrice) : null;
      out.push({
        id: String(m.id || m._id), name: String(m.name || '').trim(), price, orig,
        off: orig ? Math.round((100 * (orig - price)) / orig) : 0,
        img: String(m.imageUrl), slideImg: slideImgOf(m), store: String(r.name || ''), storeId, logo: r.logoUrl || null,
        veg: dishIsVeg(m), category: String(m.category || ''),
      });
    }
  }
  return out;
}

/** Best real offers for this diet: biggest discount first, one per restaurant, a biryani opens the slideshow. */
export function pickDeals(dishes: HomeDish[], veg: boolean, count: number, skip: Set<string> = new Set()): HomeDish[] {
  const seenStore = new Set<string>();
  const seenImg = new Set<string>();
  const picks: HomeDish[] = [];
  for (const d of dishes.filter((x) => x.veg === veg && x.off > 0 && !skip.has(x.id)).sort((a, b) => b.off - a.off || a.price - b.price)) {
    if (seenStore.has(d.storeId) || seenImg.has(d.img)) continue;
    seenStore.add(d.storeId); seenImg.add(d.img); picks.push(d);
    if (picks.length >= count) break;
  }
  return picks;
}

// ─── Food types (round icons + food-type pages) ───────────────────────────────
const has = (...w: string[]) => (d: { name: string; category: string }) => w.some((k) => `${d.category} ${d.name}`.toLowerCase().includes(k));
export type FoodType = { label: string; match: (d: { name: string; category: string }) => boolean; icon: any };
const IC = {
  allNon: require('../../assets/home-nov13/food-all-nonveg-2026-11-13.png'),
  allVeg: require('../../assets/home-nov13/food-all-veg-2026-11-13.png'),
};
export const FOOD_TYPES: Record<'nonveg' | 'veg', FoodType[]> = {
  nonveg: [
    { label: 'Biryani', match: has('biryani'), icon: require('../../assets/home-nov13/food-biryani-nonveg-2026-11-13.png') },
    { label: 'Shawarma', match: has('shawarma'), icon: require('../../assets/home-nov13/food-shawarma-nonveg-2026-11-13.png') },
    { label: 'Burgers', match: has('burger'), icon: require('../../assets/home-nov13/food-burgers-nonveg-2026-11-13.png') },
    { label: 'Noodles', match: has('noodle'), icon: require('../../assets/home-nov13/food-noodles-nonveg-2026-11-13.png') },
    { label: 'Fried rice', match: has('fried rice', 'friedrice'), icon: require('../../assets/home-nov13/food-fried-rice-nonveg-2026-11-13.png') },
    { label: 'Starters', match: has('65', 'lollipop', 'wings', 'kebab', 'tikka'), icon: require('../../assets/home-nov13/food-starters-nonveg-2026-11-13.png') },
    { label: 'Rolls', match: has('roll', 'sandwich'), icon: require('../../assets/home-nov13/food-rolls-nonveg-2026-11-13.png') },
  ],
  veg: [
    { label: 'Biryani', match: has('biryani'), icon: require('../../assets/home-nov13/food-biryani-veg-2026-11-13.png') },
    { label: 'Dosa', match: has('dosa'), icon: require('../../assets/home-nov13/food-dosa-veg-2026-11-13.png') },
    { label: 'Burgers', match: has('burger'), icon: require('../../assets/home-nov13/food-burgers-veg-2026-11-13.png') },
    { label: 'Momos', match: has('momo'), icon: require('../../assets/home-nov13/food-momos-veg-2026-11-13.png') },
    { label: 'Noodles', match: has('noodle'), icon: require('../../assets/home-nov13/food-noodles-veg-2026-11-13.png') },
    { label: 'Pasta', match: has('pasta'), icon: require('../../assets/home-nov13/food-pasta-veg-2026-11-13.png') },
    { label: 'Paneer', match: has('paneer', 'panner'), icon: require('../../assets/home-nov13/food-paneer-veg-2026-11-13.png') },
    { label: 'Fried rice', match: has('fried rice', 'friedrice'), icon: require('../../assets/home-nov13/food-fried-rice-veg-2026-11-13.png') },
  ],
};
export const foodTypeOf = (label: string, veg: boolean) => FOOD_TYPES[veg ? 'veg' : 'nonveg'].find((f) => f.label === label);

/** Round food icons: All first (three real dishes together), then the types this diet has dishes for. */
export function FoodTypeRow({ veg, theme, isDark, dishes, onOpen }: { veg: boolean; theme: HomeTheme; isDark: boolean; dishes: HomeDish[]; onOpen: (label: string) => void }) {
  const types = FOOD_TYPES[veg ? 'veg' : 'nonveg'].filter((f) => dishes.some((d) => d.veg === veg && f.match(d)));
  const ring = isDark ? '#1F1D1B' : '#FFFFFF';
  const line = isDark ? '#2A2725' : '#ECE7E3';
  const sub = isDark ? '#A39A93' : '#7A716B';
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.catRow}>
      <View style={st.cat}>
        <View style={[st.catRing, { backgroundColor: ring, borderColor: theme.acc, borderWidth: 2.5, shadowColor: theme.acc, shadowOpacity: 0.22 }]}><RNImage source={veg ? IC.allVeg : IC.allNon} style={st.catImg} /></View>
        <Text style={[st.catLbl, { color: theme.acc }]}>All</Text>
        <View style={[st.catUnder, { backgroundColor: theme.acc }]} />
      </View>
      {types.map((f) => (
        <Pressable key={f.label} style={({ pressed }) => [st.cat, pressed && st.pressIn]} onPress={() => onOpen(f.label)} accessibilityRole="button" accessibilityLabel={`${f.label}: every dish`}>
          <View style={[st.catRing, { backgroundColor: ring, borderColor: line }]}><RNImage source={f.icon} style={st.catImg} /></View>
          <Text style={[st.catLbl, { color: sub }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{f.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

// ─── Deals slideshow (inside the diet panel) ─────────────────────────────────
export function DealSlideshow({ deals, theme, onOpen, active }: { deals: HomeDish[]; theme: HomeTheme; onOpen: (d: HomeDish) => void; active: boolean }) {
  const ref = useRef<ScrollView>(null);
  const [i, setI] = useState(0);
  const iRef = useRef(0);
  const touching = useRef(false);
  // Owner, 26 Nov 2026: the next / previous slide peeked in at the edge when the banner was not exactly the screen
  // width. Each slide is now the banner's measured width (pw) and clips its own photo, so only one slide shows.
  const [pw, setPw] = useState(W);
  const pwRef = useRef(W);
  // Hero motion (owner, 6 Dec 2026: "Swiggy-level, high-class moving graphics" in ZenWe's own style). All on the native
  // driver; nothing moves when the phone's reduce-motion setting is on.
  //  - scrollX: depth parallax, the dish travels a little slower than the words when slides change;
  //  - breathe: the dish slowly breathes (gentle zoom and float) and the plate halo glows, while Home is on screen;
  //  - enter: each new slide's dish rises and settles, then % off, name, store and the Order button arrive in turn.
  const scrollX = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(1)).current;
  const still = isReduceMotionOn();
  useEffect(() => {
    if (!active || still) { breathe.stopAnimation(); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(breathe, { toValue: 0, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, still, breathe]);
  useEffect(() => {
    if (still) { enter.setValue(1); return; }
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 760, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [i, still, enter]);
  /** Fade + lift for one piece of the active slide's text, arriving between `from` and `to` of the entrance. */
  const arrive = (k: number, from: number, to: number) => (k !== i ? undefined : {
    opacity: enter.interpolate({ inputRange: [from, to], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ translateY: enter.interpolate({ inputRange: [from, to], outputRange: [14, 0], extrapolate: 'clamp' }) }],
  });
  /** The dish: parallax while sliding, rise-in on arrival, then a slow breath. */
  const dishMotion = (k: number) => {
    const parallax = scrollX.interpolate({ inputRange: [(k - 1) * pw, k * pw, (k + 1) * pw], outputRange: [-pw * 0.28, 0, pw * 0.28], extrapolate: 'clamp' });
    const rise = k === i ? enter.interpolate({ inputRange: [0, 0.8], outputRange: [22, 0], extrapolate: 'clamp' }) : new Animated.Value(0);
    const grow = k === i ? enter.interpolate({ inputRange: [0, 0.8], outputRange: [0.86, 1], extrapolate: 'clamp' }) : new Animated.Value(1);
    const breath = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.045] });
    const float = breathe.interpolate({ inputRange: [0, 1], outputRange: [0, -4] });
    return {
      opacity: k === i ? enter.interpolate({ inputRange: [0, 0.5], outputRange: [0.35, 1], extrapolate: 'clamp' }) : 1,
      transform: [{ translateX: parallax }, { translateY: Animated.add(rise, float) }, { scale: Animated.multiply(grow, breath) }],
    };
  };
  const haloGlow = { opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] }), transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }] };
  useEffect(() => { iRef.current = 0; setI(0); ref.current?.scrollTo({ x: 0, animated: false }); }, [deals]);
  useEffect(() => {
    if (!active || deals.length < 2) return;
    const id = setInterval(() => {
      if (touching.current) return;
      const next = (iRef.current + 1) % deals.length;
      ref.current?.scrollTo({ x: next * pwRef.current, animated: true });
    }, 3500);
    return () => clearInterval(id);
  }, [active, deals.length]);
  if (!deals.length) return null;
  const tint = theme.acc2;
  // Owner, 25 Nov 2026: long dish / store names ran under the photo on narrower phones. The photo is at most 170 and
  // 40% of the width on small screens; the text gets exactly the space to its left (slide padding 20, photo inset 18,
  // 10 gap), so names wrap or trim instead of overlapping.
  // Owner, 25 Nov 2026: "the image a little bigger" - up to 200 (47% of the width on small phones), 10 from the edge.
  const plateRight = 10;
  const plateSize = Math.round(Math.min(200, pw * 0.47));
  const textW = Math.max(120, pw - 20 - plateRight - plateSize - 8);
  // The big "26%" shrinks a little on narrow phones so "26% OFF TODAY" always fits beside the photo.
  const pctSize = textW < 190 ? 42 : 50;
  return (
    <View
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 0 && w !== pwRef.current) {
          pwRef.current = w; setPw(w);
          ref.current?.scrollTo({ x: iRef.current * w, animated: false });
        }
      }}
      style={{ overflow: 'hidden' }}
    >
      <Animated.ScrollView
        ref={ref as any} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={() => { touching.current = true; }}
        onScrollEndDrag={() => { touching.current = false; }}
        onMomentumScrollEnd={(e) => { const k = Math.round(e.nativeEvent.contentOffset.x / pwRef.current); iRef.current = k; setI(k); }}
        // Keeps the dots and autoplay in step where the momentum-end event does not fire (web, programmatic scrolls).
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
          useNativeDriver: true,
          listener: (e: any) => { const k = Math.round(e.nativeEvent.contentOffset.x / pwRef.current); if (k !== iRef.current && k >= 0 && k < deals.length) { iRef.current = k; setI(k); } },
        })}
        scrollEventThrottle={16}
      >
        {deals.map((d, k) => (
          <View key={d.id} style={[st.slide, { width: pw, overflow: 'hidden' }]} accessibilityLabel={`Deal ${deals.indexOf(d) + 1} of ${deals.length}: ${d.name}${d.off > 0 ? `, ${d.off}% off` : ''}`}>
            <View style={[st.deal, { width: textW }]}>
              {/* An admin-picked dish without a discount (Admin > Home slideshow) shows "Today's special", never "0% off". */}
              {d.off > 0 ? (
                <Animated.View style={[st.pctRow, arrive(k, 0.12, 0.55)]}>
                  <Text style={[st.pct, { fontSize: pctSize, lineHeight: pctSize + 4 }]}>{d.off}%</Text>
                  <Text style={st.pctSide}>OFF{'\n'}TODAY</Text>
                </Animated.View>
              ) : (
                <Animated.View style={[st.pctRow, arrive(k, 0.12, 0.55)]}>
                  <Text style={[st.pctSide, { fontSize: 24, lineHeight: 27, marginTop: 0, fontWeight: '900' }]}>TODAY'S{'\n'}SPECIAL</Text>
                </Animated.View>
              )}
              <Animated.Text style={[st.dealName, arrive(k, 0.25, 0.68)]} numberOfLines={2}>{d.name}</Animated.Text>
              <Animated.View style={[st.dealFrom, arrive(k, 0.35, 0.78)]}>
                {d.logo ? <CachedImage source={{ uri: d.logo }} style={st.dealLogo} maxWidth={60} /> : null}
                <Text style={st.dealStore} numberOfLines={1}>{d.store}</Text>
              </Animated.View>
              <Animated.View style={arrive(k, 0.45, 0.9)}>
              <Pressable onPress={() => onOpen(d)} style={st.order} accessibilityRole="button" accessibilityLabel={`Order ${d.name} for ${rupees(d.price)}`}>
                <Text style={[st.orderTxt, { color: theme.sel }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>Order now</Text>
                <View style={[st.orderPrice, { backgroundColor: theme.sel }]}>
                  <Text style={st.orderNow}>{rupees(d.price)}</Text>
                  {d.orig ? <Text style={st.orderWas}>{rupees(d.orig)}</Text> : null}
                </View>
              </Pressable>
              </Animated.View>
              {d.orig ? (
                <Animated.View style={[st.savePill, arrive(k, 0.55, 1)]}>
                  <Ionicons name="pricetag" size={11} color="#FFD79A" />
                  <Text style={[st.save, { color: '#FFD79A', marginTop: 0 }]}>You save {rupees(d.orig - d.price)}</Text>
                </Animated.View>
              ) : null}
            </View>
            {d.slideImg ? (
              // Cut-out dish floating on the red like the Groceries basket: no circle or rim, whole image (contain),
              // larger than the round photo (may reach past the right edge / top a little), soft drop shadow.
              <Animated.View style={[st.floatDish, dishMotion(k)]}>
                <Pressable onPress={() => onOpen(d)} style={{ flex: 1 }} accessibilityLabel={d.name}>
                  <CachedImage source={{ uri: d.slideImg }} style={st.floatImg} resizeMode="contain" maxWidth={440} />
                </Pressable>
              </Animated.View>
            ) : (
              <Animated.View style={[st.plate, { width: plateSize, height: plateSize, right: plateRight, top: Math.max(8, 36 + (170 - plateSize) / 2) }, dishMotion(k)]}>
                <Pressable onPress={() => onOpen(d)} style={{ flex: 1 }} accessibilityLabel={d.name}>
                  <Animated.View pointerEvents="none" style={[st.plateHalo, { width: plateSize * 1.22, height: plateSize * 1.22, borderRadius: plateSize * 0.61, left: -plateSize * 0.11, top: -plateSize * 0.11 }, haloGlow]} />
                  <View style={[st.plateRim, { width: plateSize, height: plateSize, borderRadius: plateSize / 2 }]}>
                    <CachedImage source={{ uri: d.img }} style={st.plateImg} maxWidth={360} />
                  </View>
                </Pressable>
              </Animated.View>
            )}
          </View>
        ))}
      </Animated.ScrollView>
      {deals.length > 1 && (
        <View style={st.dots}>
          {deals.map((d, k) => (
            <Pressable key={d.id} hitSlop={8} onPress={() => { iRef.current = k; setI(k); ref.current?.scrollTo({ x: k * pwRef.current, animated: true }); }} accessibilityRole="button" accessibilityLabel={`Show deal ${k + 1}`}>
              <View style={[st.dot, k === i && st.dotOn]} />
            </Pressable>
          ))}
          <Text style={st.dotCount}>{i + 1} / {deals.length}</Text>
        </View>
      )}
    </View>
  );
}

// ─── Live fire "Hot deals today" banner (Skia shader, same as the prototype's WebGL fire) ─────────────
// The words are bundled masks (letters, dark outline, flame fuel) drawn from the prototype in its Anton font;
// the shader grows thin tapering flames from the letter tops every frame. Paused when Home is not on screen.
const FIRE_SKSL = `
uniform shader m; uniform shader o; uniform shader f;
uniform float t; uniform float2 r; uniform float top;
float h(float2 p){return fract(sin(dot(p,float2(127.1,311.7)))*43758.5453);}
float n(float2 p){float2 i=floor(p);float2 q=fract(p);q=q*q*(3.0-2.0*q);
  return mix(mix(h(i),h(i+float2(1,0)),q.x),mix(h(i+float2(0,1)),h(i+float2(1,1)),q.x),q.y);}
float fbm(float2 p){float s=0.0;float a=0.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.07+float2(1.7,9.2);a*=0.5;}return s;}
float3 ramp(float x){x=clamp(x,0.0,1.6);float3 c=mix(float3(0.0),float3(0.6,0.04,0.0),smoothstep(0.0,0.2,x));
  c=mix(c,float3(1.0,0.36,0.0),smoothstep(0.16,0.45,x));c=mix(c,float3(1.0,0.76,0.14),smoothstep(0.42,0.8,x));
  return mix(c,float3(1.0,0.98,0.85),smoothstep(0.8,1.25,x));}
float sm(float2 v){return m.eval(float2(v.x*r.x,(1.0-v.y)*r.y)).r;}
float so(float2 v){return o.eval(float2(v.x*r.x,(1.0-v.y)*r.y)).r;}
float sf(float2 v){return f.eval(float2(clamp(v.x,0.0,1.0)*r.x,(1.0-clamp(v.y,0.0,1.0))*r.y)).r;}
half4 main(float2 xy){
  float2 v=float2(xy.x/r.x,1.0-xy.y/r.y);
  float2 px=float2(xy.x,r.y-xy.y)*1.6;
  float up=clamp((v.y-top)/(1.0-top),0.0,1.0);
  float2 q=float2(px.x/9.0,px.y/26.0-t*3.4);
  float2 w=float2(fbm(q+float2(0.0,t*0.6)),fbm(q+float2(5.2,1.3)));
  float tongue=fbm(q+1.6*w);
  float2 d=float2((w.x-0.5)*0.16*up,-max(v.y-top,0.0)*0.9-0.015);
  float fu=sf(v+d);
  float tall=0.72+0.6*fbm(float2(px.x/70.0,t*0.35));
  float heat=fu*(tongue*2.4-pow(up,0.85)*1.25/tall);
  float fine=n(float2(px.x/3.2,px.y/5.0-t*9.0));
  heat=max(heat,0.0)*2.3*(0.82+0.36*fine);
  heat+=fu*smoothstep(0.22,0.0,up)*0.55;
  heat*=smoothstep(0.99,0.8,v.y);
  float L=sm(v);float O=so(v);
  float flick=0.9+0.1*n(float2(t*8.0,px.x/24.0));
  float ly=clamp((v.y-(top-0.42))/0.42,0.0,1.0);
  float3 letter=mix(float3(0.8,0.1,0.02),float3(1.0,0.86,0.32),smoothstep(0.0,0.95,ly))*flick;
  float3 col=ramp(heat);float al=smoothstep(0.06,0.5,heat);
  float2 sg=float2(px.x/12.0+sin(t*1.1+px.y/23.0)*0.45,px.y/12.0-t*2.6);
  float2 id=floor(sg);float2 fp=fract(sg)-0.5;float rn=h(id);
  float2 so2=float2(h(id+3.1)-0.5,h(id+7.7)-0.5)*0.55;
  float base=sf(float2(v.x,top-0.015));
  float sp=step(0.9,rn)*smoothstep(0.07+0.10*h(id+1.9),0.0,length(fp-so2))*smoothstep(0.0,0.25,base*2.0)*step(top+0.03,v.y)*(1.0-up*0.8);
  sp*=0.6+0.4*sin(t*12.0+rn*40.0);
  col=mix(col,mix(float3(1.0,0.85,0.4),float3(1.0,0.3,0.05),up),sp*(1.0-L));al=max(al,sp);
  col=mix(col,float3(0.24,0.02,0.02),O*(1.0-L));al=max(al,O*0.95);
  col=mix(col,letter,L);al=max(al,L);
  return half4(half3(col*al),half(al));
}`;
// Made on first use, not at load: on the web Skia (CanvasKit) is still loading when this module is read, and a
// load-time Make crashed the whole web build ("reading 'RuntimeEffect'"). Phones behave the same either way.
let fireEffect: ReturnType<typeof Skia.RuntimeEffect.Make> | undefined;
const getFireEffect = () => {
  if (fireEffect === undefined) {
    try { fireEffect = Skia?.RuntimeEffect ? Skia.RuntimeEffect.Make(FIRE_SKSL) : undefined; } catch { fireEffect = null; }
  }
  return fireEffect ?? null;
};
const FIRE_TOP = 0.5105; // where the letter tops sit in the masks (export-app-assets-2026-11-13.py)
const MASK_W = 280;
const MASK_H = 76;

function FireLetters({ width, active }: { width: number; active: boolean }) {
  const mk = useImage(require('../../assets/home-nov13/fire-letters-mask-2026-11-13.png'));
  const ol = useImage(require('../../assets/home-nov13/fire-outline-mask-2026-11-13.png'));
  const fu = useImage(require('../../assets/home-nov13/fire-fuel-mask-2026-11-13.png'));
  const cw = Math.min(width, MASK_W);
  const ch = (cw * MASK_H) / MASK_W;
  const t = useSharedValue(1.3);
  const frame = useFrameCallback((f) => { t.value = f.timeSinceFirstFrame / 1000; }, false);
  useEffect(() => { frame.setActive(active); }, [active, frame]);
  const uniforms = useDerivedValue(() => ({ t: t.value, r: [cw, ch], top: FIRE_TOP }), [cw, ch]);
  const FIRE_EFFECT = getFireEffect();
  if (!FIRE_EFFECT || !mk || !ol || !fu) {
    return <Text style={[st.fireFallback, { width: cw }]}>HOT DEALS TODAY</Text>;
  }
  const rect = { x: 0, y: 0, width: cw, height: ch };
  return (
    <Canvas style={{ width: cw, height: ch }}>
      <Fill>
        <Shader source={FIRE_EFFECT} uniforms={uniforms}>
          <ImageShader image={mk} fit="fill" rect={rect} />
          <ImageShader image={ol} fit="fill" rect={rect} />
          <ImageShader image={fu} fit="fill" rect={rect} />
        </Shader>
      </Fill>
    </Canvas>
  );
}

export function FireDealsBanner({ veg, onSeeAll, active }: { veg: boolean; onSeeAll: () => void; active: boolean }) {
  const barW = W - 40;
  return (
    <View style={[st.fireBar, { backgroundColor: veg ? '#0C1F12' : '#2A0708' }]} accessibilityRole="header" accessibilityLabel="Hot deals today">
      <LinearGradient colors={veg ? ['#06110A', '#0C1F12', '#13291A'] : ['#160405', '#2A0708', '#3A0A0A']} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(255,110,20,0)', 'rgba(255,110,20,0.42)']} start={{ x: 0.3, y: 0.4 }} end={{ x: 0.3, y: 1.1 }} style={StyleSheet.absoluteFill} />
      {/* Web preview: Skia's useImage crashes before CanvasKit loads, so the web shows the text title (phones keep the fire) */}
      <View style={st.fireCanvas}>{Platform.OS === 'web'
        ? <Text style={[st.fireFallback, { width: Math.min(barW - 96, MASK_W) }]}>HOT DEALS TODAY</Text>
        : <FireLetters width={barW - 96} active={active} />}</View>
      <Pressable onPress={onSeeAll} style={st.fireSeeAll} accessibilityRole="button" accessibilityLabel="See all deals">
        <Text style={st.fireSeeAllTxt}>See all</Text>
        <Ionicons name="chevron-forward" size={13} color="#FFE7C2" />
      </Pressable>
    </View>
  );
}

// ─── Hot deals grid ───────────────────────────────────────────────────────────
export function HotDealsGrid({ deals, theme, isDark, onOpen }: { deals: HomeDish[]; theme: HomeTheme; isDark: boolean; onOpen: (d: HomeDish) => void }) {
  if (!deals.length) return null;
  const card = isDark ? '#1A1817' : '#FFFFFF';
  const line = isDark ? '#2A2725' : '#ECE7E3';
  const txt = isDark ? '#F4F1EE' : '#14110F';
  const sub = isDark ? '#A39A93' : '#7A716B';
  return (
    <View style={st.grid}>
      {/* SECRET EXPERIMENT (4 Dec): Swiggy-style photo cards. Square photo, dark fade at the bottom with the
          offer printed big on the photo; name, store and price underneath. */}
      {deals.map((d, k) => (
        <SlideUpIn key={d.id} delay={k * 80} distance={24}>
        <Pressable onPress={() => onOpen(d)} style={({ pressed }) => [st.sCard, { backgroundColor: card, borderColor: line }, pressed && st.pressIn]} accessibilityRole="button" accessibilityLabel={`${d.name}, ${d.off}% off, ${rupees(d.price)}`}>
          <View style={[st.sPhoto, { borderColor: line, backgroundColor: card }]}>
            <CachedImage source={{ uri: d.img }} style={st.sImg} maxWidth={360} />
            <View style={st.sTicketAt} pointerEvents="none"><ZenTicket big={`${d.off}% OFF`} color={theme.acc} /></View>
          </View>
          <View style={st.sNameRow}>
            <FoodMark veg={d.veg} size={11} />
            <Text style={[st.sName, { color: txt }]} numberOfLines={2}>{d.name}</Text>
          </View>
          <Text style={[st.sStore, { color: sub }]} numberOfLines={1}>{d.store}</Text>
          <Text style={[st.sPrice, { color: txt }]}>{rupees(d.price)}{d.orig ? <Text style={[st.sWas, { color: sub }]}>  {rupees(d.orig)}</Text> : null}</Text>
        </Pressable>
        </SlideUpIn>
      ))}
    </View>
  );
}

// SECRET EXPERIMENT (4 Dec): ZenWe's own offer badge (a punched coupon ticket in the brand colour), used on the deal
// cards and the restaurant rows instead of Swiggy-style white text on a dark fade.
export function ZenTicket({ big, small, color }: { big: string; small?: string; color: string }) {
  return (
    <View style={[st.tk, { backgroundColor: color }]}>
      <View style={[st.tkNotch, { left: -5 }]} />
      <View style={[st.tkNotch, { right: -5 }]} />
      <Ionicons name="pricetag" size={11} color="#FFFFFF" />
      <View>
        {!!small && <Text style={st.tkSmall}>{small}</Text>}
        <Text style={st.tkBig} numberOfLines={1}>{big}</Text>
      </View>
    </View>
  );
}

// ─── "Restaurants near you" banner ────────────────────────────────────────────
export function RestaurantsBanner({ theme, count, logos, openCount }: { theme: HomeTheme; count: number; logos: string[]; openCount?: number }) {
  const shown = logos.slice(0, 4);
  return (
    <LinearGradient colors={[theme.top, theme.sel]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.restBar}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.restTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>RESTAURANTS NEAR YOU</Text>
        {/* how many are open right now (real store status); falls back to the campus line */}
        <Text style={st.restSub} numberOfLines={1}>
          {count} {count === 1 ? 'place' : 'places'} · {typeof openCount === 'number' && openCount > 0 ? <Text style={st.restOpen}>{openCount} open now</Text> : 'deliver to campus'}
        </Text>
      </View>
      <View style={st.restLogos}>
        {shown.map((u, k) => <CachedImage key={u + k} source={{ uri: u }} style={[st.restLogo, k > 0 && { marginLeft: -9 }]} maxWidth={80} />)}
        {count > shown.length && <View style={[st.restLogo, st.restMore, { marginLeft: -9 }]}><Text style={[st.restMoreTxt, { color: theme.acc }]}>+{count - shown.length}</Text></View>}
      </View>
    </LinearGradient>
  );
}

// ─── Deliver-to (header) + picker sheet ───────────────────────────────────────
// Campus -> hostel block -> room, the same campus directory and wording as checkout ("The rider calls you at your
// hostel gate."). Signed in: saved on the profile (what checkout reads). Guest: kept on this phone.
const GUEST_DROP_KEY = 'zenwe_dropoff_guest_v1';
type Drop = { block: string; room: string };

export function useDropoff() {
  const { user, setUser } = useAuth();
  const [guest, setGuest] = useState<Drop | null>(null);
  useEffect(() => { AsyncStorage.getItem(GUEST_DROP_KEY).then((v) => { try { const p = v ? JSON.parse(v) : null; if (p && p.block) setGuest(p); } catch { /* ignore */ } }).catch(() => {}); }, []);
  const drop: Drop | null = user?.hostelBlock ? { block: cleanBlock(user.hostelBlock), room: cleanRoom((user as any).roomNumber) } : guest;
  const save = useCallback(async (d: Drop) => {
    if (user) {
      const updated = await saveHostelToProfile(d.block, d.room);
      setUser(updated);
    } else {
      setGuest(d);
      await AsyncStorage.setItem(GUEST_DROP_KEY, JSON.stringify(d)).catch(() => {});
    }
  }, [user, setUser]);
  return { drop, save };
}

// SECRET EXPERIMENT (4 Dec): on Home open the Deliver-to line slides in once and the pin gives one soft pulse,
// so the student sees where the order goes (ZenWe's take on a launch address check; no extra splash, no loop).
let deliverIntroPlayed = false;
export function DeliverToButton({ campusName, drop, onPress }: { campusName: string; drop: Drop | null; onPress: () => void }) {
  const line2 = drop?.block ? `${drop.block}${drop.room ? `, Room ${drop.room}` : ''}` : campusName;
  const still = deliverIntroPlayed || isReduceMotionOn();
  const enter = useRef(new Animated.Value(still ? 1 : 0)).current;
  const pin = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (still) return;
    deliverIntroPlayed = true;
    Animated.sequence([
      Animated.timing(enter, { toValue: 1, duration: 420, delay: 250, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(pin, { toValue: 1.35, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(pin, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
      ]),
    ]).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View style={{ flexShrink: 1, minWidth: 0, opacity: enter, transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
    <Pressable onPress={onPress} style={st.where} accessibilityRole="button" accessibilityLabel={`Delivering to ${line2}. Change`} hitSlop={6}>
      <Text style={st.whereTop} numberOfLines={1}>{drop?.block ? `Deliver to · ${campusName}` : 'Delivering to'}</Text>
      <View style={st.whereRow}>
        <Animated.View style={{ transform: [{ scale: pin }] }}><Ionicons name="location" size={12} color="#FFC9A8" /></Animated.View>
        <Text style={st.whereMain} numberOfLines={1}>{line2}</Text>
        <Ionicons name="chevron-down" size={12} color="rgba(255,255,255,0.85)" />
      </View>
    </Pressable>
    </Animated.View>
  );
}

export function DeliverySheet({ visible, onClose, theme, isDark, drop, onSave }: { visible: boolean; onClose: () => void; theme: HomeTheme; isDark: boolean; drop: Drop | null; onSave: (d: Drop) => Promise<void> }) {
  const campuses = useCampusHostelBlocks(visible).filter((c) => isCollegeKey(c.code.toLowerCase()));
  const college = useCollege();
  const [code, setCode] = useState<CollegeKey | null>(null);
  const [block, setBlock] = useState('');
  const [room, setRoom] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!visible) return;
    setCode(college);
    setBlock(drop?.block || ''); setRoom(drop?.room || ''); setErr('');
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  // No saved college yet but a saved hostel: pick the campus that has that block (so "Deliver here" works at once).
  useEffect(() => {
    if (!visible || code || !drop?.block || !campuses.length) return;
    const b = drop.block.trim().toLowerCase();
    const hit = campuses.find((c) => (c.blocks || []).some((x: string) => String(x).trim().toLowerCase() === b));
    if (hit) setCode(hit.code.toLowerCase() as CollegeKey);
    else if (campuses.length === 1) setCode(campuses[0].code.toLowerCase() as CollegeKey);
  }, [visible, campuses, code, drop?.block]);
  const camp = campuses.find((c) => c.code.toLowerCase() === code) || null;
  // Owner, 24 Nov 2026: SRM AP asks hostel block, then room; Amrita has one drop point, its main gate.
  const isAmrita = code === 'amrita';
  const card = isDark ? '#1A1817' : '#FFFFFF';
  const page = isDark ? '#0E0D0C' : '#F6F4F2';
  const line = isDark ? '#2A2725' : '#ECE7E3';
  const txt = isDark ? '#F4F1EE' : '#14110F';
  const sub = isDark ? '#A39A93' : '#7A716B';
  const ok = !busy && (isAmrita || (!!code && !!block.trim() && !!cleanRoom(room)));
  const save = async () => {
    if (!ok) return;
    setBusy(true); setErr('');
    try {
      if (code && code !== college) setCollege(code);
      await onSave(isAmrita ? { block: AMRITA_DROP, room: '' } : { block: cleanBlock(block), room: cleanRoom(room) });
      onClose();
    } catch (e: any) {
      setErr(e?.message || "Couldn't save. Try again.");
    } finally { setBusy(false); }
  };
  const chip = (on: boolean) => [st.chip, { backgroundColor: on ? `${theme.acc}1A` : page, borderColor: on ? theme.acc : line }];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={st.scrim} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.sheetWrap}>
        <View style={[st.sheet, { backgroundColor: card }]}>
          <View style={[st.grab, { backgroundColor: line }]} />
          <Text style={[st.sheetTitle, { color: txt }]}>Where should we deliver?</Text>
          <Text style={[st.sheetNote, { color: sub }]}>{isAmrita ? 'The rider meets you at the main gate.' : 'The rider calls you at your hostel gate.'}</Text>
          <Text style={[st.lbl, { color: sub }]}>CAMPUS</Text>
          <View style={st.chips}>
            {campuses.length === 0 ? <ActivityIndicator color={theme.acc} /> : campuses.map((c) => {
              const k = c.code.toLowerCase() as CollegeKey;
              return (
                <Pressable key={c.code} onPress={() => { if (k !== code) { setBlock(''); setRoom(''); } setCode(k); }} style={chip(k === code)} accessibilityRole="radio" accessibilityState={{ selected: k === code }}>
                  {k === code && <Ionicons name="checkmark-circle" size={15} color={theme.acc} />}
                  <Text style={[st.chipTxt, { color: k === code ? theme.acc : txt }]}>{c.name}</Text>
                </Pressable>
              );
            })}
          </View>
          {isAmrita ? (<>
            <Text style={[st.lbl, { color: sub }]}>DROP POINT</Text>
            <View style={[st.chip, { backgroundColor: `${theme.acc}1A`, borderColor: theme.acc, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }]}>
              <Ionicons name="location" size={14} color={theme.acc} />
              <Text style={[st.chipTxt, { color: theme.acc }]}>{AMRITA_DROP}</Text>
            </View>
          </>) : code ? (<>
            <Text style={[st.lbl, { color: sub }]}>HOSTEL BLOCK</Text>
            {camp && camp.blocks.length ? (
              <View style={st.chips}>
                {camp.blocks.map((b) => (
                  <Pressable key={b} onPress={() => setBlock(b)} style={chip(b === block)} accessibilityRole="radio" accessibilityState={{ selected: b === block }}>
                    {b === block && <Ionicons name="checkmark-circle" size={15} color={theme.acc} />}
                    <Text style={[st.chipTxt, { color: b === block ? theme.acc : txt }]}>{b}</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <TextInput value={block} onChangeText={setBlock} placeholder="Hostel block" placeholderTextColor={sub} maxLength={60} style={[st.input, { backgroundColor: page, borderColor: line, color: txt }]} />
            )}
            {!!block.trim() && (<>
              <Text style={[st.lbl, { color: sub }]}>ROOM NUMBER</Text>
              <TextInput value={room} onChangeText={setRoom} placeholder="e.g. 304" placeholderTextColor={sub} maxLength={20} style={[st.input, { backgroundColor: page, borderColor: line, color: txt }]} />
            </>)}
          </>) : null}
          {!!err && <Text style={st.err}>{err}</Text>}
          <Pressable onPress={save} disabled={!ok} style={({ pressed }) => [st.saveBtn, { backgroundColor: theme.acc, opacity: ok ? (pressed ? 0.85 : 1) : 0.45 }]} accessibilityRole="button" accessibilityState={{ disabled: !ok }}>
            {busy ? <ActivityIndicator color="#fff" /> : (
              <Text style={st.saveTxt} numberOfLines={1}>
                {ok ? (isAmrita ? `Deliver to ${AMRITA_DROP}` : `Deliver to ${cleanBlock(block)}, Room ${cleanRoom(room)}`) : 'Deliver here'}
              </Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const st = StyleSheet.create({
  // food types
  catRow: { gap: 12, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 4 },
  cat: { width: 64, alignItems: 'center' },
  catRing: { width: 54, height: 54, borderRadius: 27, borderWidth: 1, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  catImg: { width: 44, height: 44, resizeMode: 'contain' },
  catLbl: { fontSize: 11.5, fontWeight: '700', marginTop: 7, maxWidth: 76, textAlign: 'center' },
  catUnder: { width: 20, height: 3, borderRadius: 2, marginTop: 3 },
  pressIn: { transform: [{ scale: 0.95 }], opacity: 0.92 },
  // slideshow
  slide: { height: 252, paddingHorizontal: 20, paddingTop: 6, flexDirection: 'row', alignItems: 'center' },
  deal: { width: '52%', zIndex: 2 },
  pctRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  pct: { fontSize: 50, fontWeight: '900', color: '#FFFFFF', letterSpacing: -2, lineHeight: 54, textShadowColor: 'rgba(0,0,0,0.18)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6 },
  pctSide: { fontSize: 14, fontWeight: '900', color: '#FFFFFF', lineHeight: 16, marginTop: 9, letterSpacing: 0.8 },
  dealName: { fontSize: 16, fontWeight: '800', color: '#FFFFFF', marginTop: 8, lineHeight: 20, textShadowColor: 'rgba(0,0,0,0.15)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  dealFrom: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  dealLogo: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.9)', backgroundColor: '#FFFFFF' },
  dealStore: { fontSize: 12.5, fontWeight: '600', color: 'rgba(255,255,255,0.88)', flexShrink: 1 },
  order: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, marginTop: 14, height: 38, paddingLeft: 14, paddingRight: 5, borderRadius: 19, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  orderTxt: { fontSize: 13, fontWeight: '900', flexShrink: 0 },
  orderPrice: { flexDirection: 'row', gap: 4, height: 28, paddingHorizontal: 10, borderRadius: 14, alignItems: 'center' },
  orderNow: { color: '#fff', fontSize: 13, fontWeight: '800' },
  orderWas: { color: 'rgba(255,255,255,0.78)', fontSize: 10.5, textDecorationLine: 'line-through', fontWeight: '700' },
  save: { fontSize: 11.5, fontWeight: '800', marginTop: 6 },
  savePill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.18)', borderWidth: 1, borderColor: 'rgba(255,215,154,0.35)' },
  plate: { position: 'absolute', right: 18, top: 28, width: 170, height: 170 },
  // Owner, 24 Nov 2026: no ring around the slideshow photo (the dark rim, outline and shadow are gone) - just the image.
  plateRim: { width: 170, height: 170, borderRadius: 85, overflow: 'hidden', borderWidth: 3, borderColor: 'rgba(255,255,255,0.22)', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  plateHalo: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  plateImg: { width: '100%', height: '100%' },
  // Floating cut-out (no frame) with a soft drop shadow that follows the dish's outline: iOS draws a frameless view's
  // shadow from its content's alpha; Android and web use a drop-shadow filter (a box shadow would draw a square).
  floatDish: {
    position: 'absolute', right: -4, top: 10, width: 200, height: 200,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 12 } },
      default: { filter: 'drop-shadow(0px 12px 10px rgba(0,0,0,0.35))' },
    }),
  },
  floatImg: { width: '100%', height: '100%', resizeMode: 'contain', backgroundColor: 'transparent' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, marginTop: -6, height: 22 },
  dotCount: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '800', marginLeft: 6, letterSpacing: 0.3 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotOn: { width: 22, backgroundColor: '#FFFFFF' },
  // fire banner
  fireBar: { marginHorizontal: 20, marginTop: 24, height: 76, borderRadius: 18, overflow: 'hidden', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingRight: 14, shadowColor: '#5A060A', shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  fireCanvas: { alignSelf: 'flex-end' },
  fireFallback: { color: '#FFC24A', fontSize: 24, fontWeight: '900', letterSpacing: 1, paddingLeft: 16, paddingBottom: 12 },
  fireSeeAll: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 7, paddingLeft: 13, paddingRight: 9, borderRadius: 999, marginBottom: 14, backgroundColor: 'rgba(255,120,40,0.18)', borderWidth: 1, borderColor: 'rgba(255,170,90,0.38)' },
  fireSeeAllTxt: { color: '#FFE7C2', fontSize: 12.5, fontWeight: '800' },
  // hot deals grid
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 18, rowGap: 22 },
  // SECRET EXPERIMENT (4 Dec): Swiggy-style photo deal cards
  sCard: { width: (W - 54) / 2, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, padding: 8, paddingBottom: 12, shadowColor: '#000', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  sPhoto: { width: '100%', aspectRatio: 1, borderRadius: 18, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  sImg: { width: '100%', height: '100%' },
  sTicketAt: { position: 'absolute', left: 10, bottom: 10 },
  sPrice: { fontSize: 14.5, fontWeight: '800', marginTop: 4 },
  sWas: { fontSize: 12, fontWeight: '500', textDecorationLine: 'line-through' },
  tk: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 11, paddingRight: 12, paddingVertical: 6, borderRadius: 9, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.9)', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  tkNotch: { position: 'absolute', top: '50%', marginTop: -5, width: 10, height: 10, borderRadius: 5, backgroundColor: '#FFFFFF' },
  tkSmall: { color: 'rgba(255,255,255,0.9)', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
  tkBig: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', letterSpacing: 0.1 },
  sOffer: { position: 'absolute', left: 12, right: 10, bottom: 10 },
  sOfferBig: { color: '#FFFFFF', fontSize: 24, fontWeight: '900', letterSpacing: -0.3 },
  sOfferSmall: { color: 'rgba(255,255,255,0.92)', fontSize: 11, fontWeight: '800', letterSpacing: 0.4, marginTop: 1 },
  sNameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 9 },
  sName: { flex: 1, fontSize: 14.5, fontWeight: '800', lineHeight: 19, minHeight: 38 },
  sStore: { fontSize: 12.5, marginTop: 2 },
  card: { width: (W - 52) / 2, borderRadius: 18, borderWidth: 1, paddingTop: 46, paddingHorizontal: 10, paddingBottom: 10, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  cardArt: { position: 'absolute', top: -36, width: 80, height: 80, borderRadius: 40, padding: 3, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  cardImg: { width: '100%', height: '100%', borderRadius: 37 },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  offPill: { borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2 },
  offTxt: { color: '#fff', fontSize: 9.5, fontWeight: '800' },
  cardName: { fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: 5 },
  cardStore: { fontSize: 10, marginTop: 2 },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch', marginTop: 'auto', paddingTop: 6 },
  cardPrice: { fontSize: 13, fontWeight: '800' },
  cardWas: { fontSize: 9.5, fontWeight: '500', textDecorationLine: 'line-through' },
  cardAdd: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  // restaurants banner
  restBar: { marginHorizontal: 20, marginTop: 30, height: 76, borderRadius: 18, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 14, gap: 10, shadowColor: '#4A0812', shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  restTitle: { color: '#FFD27A', fontSize: 18, fontWeight: '900', letterSpacing: 1.2, textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  restSub: { color: 'rgba(255,255,255,0.78)', fontSize: 10.5, fontWeight: '700', marginTop: 5 },
  restOpen: { color: '#B8F5C8', fontWeight: '900' },
  restLogos: { flexDirection: 'row', alignItems: 'center' },
  restLogo: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)' },
  restMore: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  restMoreTxt: { fontSize: 11, fontWeight: '800' },
  // deliver to
  where: { alignItems: 'flex-end', maxWidth: 170, flexShrink: 1, minWidth: 0 },
  whereTop: { fontSize: 10.5, fontWeight: '600', color: 'rgba(255,255,255,0.7)', maxWidth: '100%' },
  whereRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1, maxWidth: '100%' },
  whereMain: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF', flexShrink: 1 },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 30 },
  grab: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
  sheetTitle: { fontSize: 18, fontWeight: '800' },
  sheetNote: { fontSize: 12, marginTop: 3 },
  lbl: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, marginTop: 16, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 14 },
  chipTxt: { fontSize: 12.5, fontWeight: '700' },
  input: { height: 46, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 14, fontSize: 15, fontWeight: '600' },
  err: { color: '#DC2626', fontSize: 12, marginTop: 8 },
  saveBtn: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  saveTxt: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
