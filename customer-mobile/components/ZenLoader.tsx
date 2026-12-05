/**
 * ZenWe's own loading animation (secret experiment, 4 Dec 2026; owner: "instead of the circular loader, make our
 * own"). A small bowl in the given colour with three steam lines that rise and fade one after another, like a
 * freshly cooked dish. Drop-in for react-native's ActivityIndicator (same size / color / animating / style props),
 * so existing screens switch by import only. Still (no motion) when the phone asks for reduced motion.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleProp, View, ViewStyle } from 'react-native';
import { isReduceMotionOn } from '../utils/reduceMotion';

type Props = {
  size?: 'small' | 'large' | number;
  color?: string;
  animating?: boolean;
  style?: StyleProp<ViewStyle>;
  hidesWhenStopped?: boolean;
  accessibilityLabel?: string;
  testID?: string;
};

const CYCLE = 1200;

export default function ZenLoader({ size = 'small', color = '#C8102E', animating = true, style, hidesWhenStopped = true, accessibilityLabel = 'Loading', testID }: Props) {
  const box = typeof size === 'number' ? size : size === 'large' ? 40 : 22;
  const lines = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;
  const still = !animating || isReduceMotionOn();
  useEffect(() => {
    if (still) return;
    // Each steam line restarts itself after every rise (an explicit restart: Animated.loop stalled after one pass on web).
    let alive = true;
    const run = (v: Animated.Value) => {
      if (!alive) return;
      v.setValue(0);
      Animated.timing(v, { toValue: 1, duration: CYCLE, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web', isInteraction: false })
        .start(({ finished }) => { if (finished) run(v); });
    };
    const timers = lines.map((v, k) => setTimeout(() => run(v), (k * CYCLE) / 3));
    return () => { alive = false; timers.forEach(clearTimeout); lines.forEach((v) => { v.stopAnimation(); v.setValue(0); }); };
  }, [still, lines]);
  if (!animating && hidesWhenStopped) return null;

  const bowlW = box * 0.82;
  const bowlH = box * 0.36;
  const steamH = box * 0.34;
  const steamW = Math.max(2, box * 0.09);
  const gap = box * 0.16;
  return (
    <View style={[{ width: box, height: box, alignItems: 'center', justifyContent: 'flex-end' }, style]} accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} testID={testID}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginBottom: box * 0.06 }}>
        {lines.map((v, k) => (
          <Animated.View
            key={k}
            style={{
              width: steamW, height: steamH, borderRadius: steamW, backgroundColor: color, marginHorizontal: gap / 2,
              // rise and fade: appears, lifts, thins out
              opacity: still ? 0.55 : v.interpolate({ inputRange: [0, 0.25, 0.6, 1], outputRange: [0, 1, 0.9, 0] }),
              transform: still ? [] : [
                { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [box * 0.06, -box * 0.22] }) },
                { scaleY: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.5, 1, 0.7] }) },
              ],
            }}
          />
        ))}
      </View>
      {/* bowl: a rim and a rounded body */}
      <View style={{ width: bowlW + box * 0.1, height: Math.max(2, box * 0.08), borderRadius: box, backgroundColor: color }} />
      <View style={{ width: bowlW, height: bowlH, backgroundColor: color, borderBottomLeftRadius: bowlW / 2, borderBottomRightRadius: bowlW / 2, opacity: 0.92 }} />
    </View>
  );
}
