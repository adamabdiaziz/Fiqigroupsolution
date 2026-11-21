/**
 * Aurora — soft, saturated light drifting behind a surface (the 2026 "mesh
 * gradient" look), drawn as SVG radial gradients so it is crisp at any size
 * and costs no image download. Motion is slow and stops when the system
 * asks for reduced motion.
 */
import { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

type Blob = { color: string; x: string; y: string; r: string; o?: number };
const PRESETS: Record<string, { base: string; blobs: Blob[] }> = {
  emerald: { base: '#04281C', blobs: [
    { color: '#12B76A', x: '15%', y: '10%', r: '65%', o: 0.85 },
    { color: '#F5A524', x: '95%', y: '30%', r: '55%', o: 0.55 },
    { color: '#0EA5E9', x: '30%', y: '100%', r: '70%', o: 0.5 },
  ] },
  dusk: { base: '#1A0B07', blobs: [
    { color: '#F97316', x: '80%', y: '15%', r: '70%', o: 0.8 },
    { color: '#E11D48', x: '10%', y: '40%', r: '60%', o: 0.55 },
    { color: '#12B76A', x: '50%', y: '110%', r: '75%', o: 0.45 },
  ] },
  ocean: { base: '#041B2A', blobs: [
    { color: '#0EA5E9', x: '20%', y: '15%', r: '70%', o: 0.75 },
    { color: '#12B76A', x: '90%', y: '75%', r: '65%', o: 0.6 },
    { color: '#8B5CF6', x: '85%', y: '5%', r: '45%', o: 0.45 },
  ] },
  night: { base: '#03140E', blobs: [
    { color: '#0FA968', x: '10%', y: '0%', r: '70%', o: 0.55 },
    { color: '#F5A524', x: '100%', y: '20%', r: '45%', o: 0.3 },
    { color: '#0369A1', x: '60%', y: '120%', r: '70%', o: 0.35 },
  ] },
};

export function Aurora({ preset = 'emerald', style, animate = true }: { preset?: keyof typeof PRESETS; style?: ViewStyle; animate?: boolean }) {
  const p = PRESETS[preset];
  const reduce = useReducedMotion();
  const s = useSharedValue(0);
  useEffect(() => {
    if (!animate || reduce) return;
    s.set(withRepeat(withTiming(1, { duration: 14000, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [animate, reduce, s]);
  const drift = useAnimatedStyle(() => ({ transform: [{ translateX: (s.get() - 0.5) * 40 }, { translateY: (0.5 - s.get()) * 26 }, { scale: 1.12 + s.get() * 0.06 }] }));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: p.base, overflow: 'hidden' }, style]}>
      <Animated.View style={[StyleSheet.absoluteFill, drift]}>
        <Svg width="100%" height="100%">
          <Defs>
            {p.blobs.map((b, i) => (
              <RadialGradient key={i} id={`a${preset}${i}`} cx={b.x} cy={b.y} rx={b.r} ry={b.r} fx={b.x} fy={b.y} gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={b.color} stopOpacity={b.o ?? 0.7} />
                <Stop offset="1" stopColor={b.color} stopOpacity={0} />
              </RadialGradient>
            ))}
          </Defs>
          {p.blobs.map((_, i) => <Rect key={i} x="0" y="0" width="100%" height="100%" fill={`url(#a${preset}${i})`} />)}
        </Svg>
      </Animated.View>
    </View>
  );
}
