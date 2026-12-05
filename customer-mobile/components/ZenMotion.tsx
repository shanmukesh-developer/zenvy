/**
 * ZenWe micro-animations (secret experiment, 4 Dec 2026; owner: "I want animations"). Small, purposeful motion that
 * answers what the student just did: never a loop. Both stay still when the phone asks for reduced motion.
 *   <PopOnChange value={isFav}>  - a quick spring pop each time `value` changes (not on first render)
 *   <PopIn>                      - a spring scale-in when the child first appears
 *   <SlideUpIn>                  - rises and fades in when it first appears (bars, toasts)
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleProp, ViewStyle } from 'react-native';
import { isReduceMotionOn } from '../utils/reduceMotion';

const native = Platform.OS !== 'web';

export function PopOnChange({ value, children, scale = 1.28, style, when = true }: { value: unknown; children: React.ReactNode; scale?: number; style?: StyleProp<ViewStyle>; when?: boolean }) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (isReduceMotionOn() || !when) return;
    v.setValue(1);
    Animated.sequence([
      Animated.timing(v, { toValue: scale, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.spring(v, { toValue: 1, friction: 4, tension: 160, useNativeDriver: native }),
    ]).start();
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children}</Animated.View>;
}

export function PopIn({ children, from = 0.82, style }: { children: React.ReactNode; from?: number; style?: StyleProp<ViewStyle> }) {
  const still = isReduceMotionOn();
  const v = useRef(new Animated.Value(still ? 1 : from)).current;
  useEffect(() => {
    if (still) return;
    Animated.spring(v, { toValue: 1, friction: 5, tension: 180, useNativeDriver: native }).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children}</Animated.View>;
}

export function SlideUpIn({ children, distance = 40, delay = 0, style }: { children: React.ReactNode; distance?: number; delay?: number; style?: StyleProp<ViewStyle> }) {
  const still = isReduceMotionOn();
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    Animated.timing(v, { toValue: 1, duration: 320, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Fills from the left once when it first appears (a progress step that was just reached). */
export function FillIn({ color, delay = 0, style }: { color: string; delay?: number; style?: StyleProp<ViewStyle> }) {
  const still = isReduceMotionOn();
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  const [w, setW] = React.useState(0);
  useEffect(() => {
    if (still || !w) return;
    Animated.timing(v, { toValue: 1, duration: 520, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [w]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[{ flex: 1, backgroundColor: color }, style, w ? { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-w, 0] }) }] } : null]}
    />
  );
}
