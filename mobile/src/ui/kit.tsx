/**
 * The Fiqi Group UI kit — every screen is built from these pieces, so the
 * app reads as one system: serif headings, quiet surfaces, one strong
 * green action per screen, soft motion, a haptic tap on every press.
 */
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useEffect } from 'react';
import {
  ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput,
  type TextInputProps, type TextStyle, useColorScheme, View, type ViewStyle,
} from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Fonts, MaxWidth, Radius, Space, type Palette } from '@/constants/theme';
import { initials } from '@/lib/format';
import { Icon, type IconName } from './icon';

export function useTheme(): Palette & { dark: boolean } {
  const dark = useColorScheme() === 'dark';
  return { ...(dark ? Colors.dark : Colors.light), dark };
}

export const tap = (kind: 'light' | 'medium' | 'success' | 'warning' = 'light') => {
  if (Platform.OS === 'web') return;
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else if (kind === 'warning') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

/* ---------------------------------------------------------------- text */
type TxtVariant = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'small' | 'label' | 'eyebrow' | 'num' | 'numBig';
export function Txt({ v = 'body', color, style, children, numberOfLines, center }: {
  v?: TxtVariant; color?: string; style?: TextStyle | TextStyle[]; children: ReactNode; numberOfLines?: number; center?: boolean;
}) {
  const t = useTheme();
  const base: Record<TxtVariant, TextStyle> = {
    display: { fontFamily: Fonts.serif, fontSize: 34, lineHeight: 39, letterSpacing: -0.6, color: t.ink },
    h1: { fontFamily: Fonts.serif, fontSize: 27, lineHeight: 32, letterSpacing: -0.4, color: t.ink },
    h2: { fontFamily: Fonts.serif, fontSize: 21, lineHeight: 26, letterSpacing: -0.2, color: t.ink },
    h3: { fontSize: 16, lineHeight: 21, fontWeight: '700', color: t.ink },
    body: { fontSize: 15.5, lineHeight: 23, color: t.ink2 },
    bodyStrong: { fontSize: 15.5, lineHeight: 22, fontWeight: '600', color: t.ink },
    small: { fontSize: 13, lineHeight: 18, color: t.muted },
    label: { fontSize: 13.5, lineHeight: 18, fontWeight: '600', color: t.ink2 },
    eyebrow: { fontSize: 11.5, lineHeight: 15, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase', color: t.pri },
    num: { fontSize: 15, fontWeight: '700', color: t.ink, fontVariant: ['tabular-nums'] },
    numBig: { fontFamily: Fonts.serif, fontSize: 40, lineHeight: 44, letterSpacing: -0.8, color: t.ink, fontVariant: ['tabular-nums'] },
  };
  return (
    <Text numberOfLines={numberOfLines} style={[base[v], color ? { color } : null, center ? { textAlign: 'center' } : null, style as TextStyle]}>
      {children}
    </Text>
  );
}

/* -------------------------------------------------------------- button */
type BtnKind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
export function Button({ title, onPress, kind = 'primary', icon, loading, disabled, small, style, full = true, haptic = 'light' }: {
  title: string; onPress?: () => void; kind?: BtnKind; icon?: IconName; loading?: boolean; disabled?: boolean; small?: boolean;
  style?: ViewStyle; full?: boolean; haptic?: 'light' | 'medium' | 'success';
}) {
  const t = useTheme();
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const fg = kind === 'primary' || kind === 'danger' ? t.onPri : kind === 'gold' ? '#1C2A20' : kind === 'ghost' ? t.pri : t.ink;
  const inner = (
    <View style={[st.btnInner, small && st.btnSmall]}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} width={1.9} /> : null}
      <Text style={[st.btnText, small && { fontSize: 14 }, { color: fg }]} numberOfLines={1}>{title}</Text>
    </View>
  );
  return (
    <Animated.View style={[anim, full ? { alignSelf: 'stretch' } : { alignSelf: 'flex-start' }, style]}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={title} disabled={disabled || loading}
        onPressIn={() => { s.set(withSpring(0.97, { damping: 18, stiffness: 400 })); }}
        onPressOut={() => { s.set(withSpring(1, { damping: 14, stiffness: 300 })); }}
        onPress={() => { tap(haptic); onPress?.(); }}
        style={({ pressed }) => [st.btn, { opacity: disabled ? 0.5 : pressed && kind !== 'primary' ? 0.85 : 1 },
          kind === 'secondary' && { backgroundColor: t.surface, borderColor: t.line2, borderWidth: 1 },
          kind === 'ghost' && { backgroundColor: t.priSoft },
          kind === 'danger' && { backgroundColor: t.bad },
          kind === 'gold' && { backgroundColor: '#FFC14D' },
          small && { minHeight: 40, borderRadius: Radius.sm }]}>
        {kind === 'primary'
          ? <LinearGradient colors={t.dark ? ['#3DDC97', '#12B76A'] : ['#07804F', '#043D27']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: small ? Radius.sm : Radius.md }]} />
          : null}
        {inner}
      </Pressable>
    </Animated.View>
  );
}

/* ---------------------------------------------------------------- card */
export function Card({ children, style, pad = Space.lg, onPress, elevated }: { children: ReactNode; style?: ViewStyle | ViewStyle[]; pad?: number; onPress?: () => void; elevated?: boolean }) {
  const t = useTheme();
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const body = (
    <View style={[{ backgroundColor: t.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: t.line, padding: pad },
      elevated && { shadowColor: t.shadow, shadowOpacity: t.dark ? 0.4 : 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 3 },
      style as ViewStyle]}>
      {children}
    </View>
  );
  if (!onPress) return body;
  return (
    <Animated.View style={anim}>
      <Pressable accessibilityRole="button" onPress={() => { tap(); onPress(); }}
        onPressIn={() => { s.set(withSpring(0.985)); }} onPressOut={() => { s.set(withSpring(1)); }}>
        {body}
      </Pressable>
    </Animated.View>
  );
}

/* ----------------------------------------------------------------- tag */
export function Tag({ text, tone = 'mute' }: { text: string; tone?: 'ok' | 'warn' | 'bad' | 'info' | 'mute' | 'gold' }) {
  const t = useTheme();
  const c = { ok: [t.priSoft, t.pri], warn: [t.warnSoft, t.warn], bad: [t.badSoft, t.bad], info: [t.surface3, t.ink2], mute: [t.surface3, t.muted], gold: [t.goldSoft, t.gold] }[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: Radius.pill, backgroundColor: c[0] }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c[1] }} />
      <Text style={{ fontSize: 12, fontWeight: '700', color: c[1] }}>{text}</Text>
    </View>
  );
}

/* ------------------------------------------------------- progress bar */
export function Progress({ pct, height = 8, tone }: { pct: number; height?: number; tone?: string }) {
  const t = useTheme();
  const w = useSharedValue(0);
  useEffect(() => { w.value = withTiming(Math.max(1.5, Math.min(100, pct)), { duration: 1100, easing: Easing.out(Easing.cubic) }); }, [pct, w]);
  const anim = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: t.surface3, overflow: 'hidden' }}
      accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <Animated.View style={[{ height: '100%', borderRadius: height, backgroundColor: tone || t.pri }, anim]} />
    </View>
  );
}

/* -------------------------------------------------------------- skeleton */
export function Skeleton({ h = 16, w = '100%', r = 8, style }: { h?: number; w?: number | `${number}%`; r?: number; style?: ViewStyle }) {
  const t = useTheme();
  const o = useSharedValue(0.55);
  useEffect(() => { o.value = withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0.55, { duration: 700 })), -1); }, [o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ height: h, width: w, borderRadius: r, backgroundColor: t.surface3 }, anim, style]} />;
}

/* ---------------------------------------------------------------- field */
export function Field({ label, hint, optional, error, multiline, style, ...rest }: TextInputProps & { label: string; hint?: string; optional?: boolean; error?: string | null }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 13.5, fontWeight: '600', color: t.ink2 }}>
        {label}{optional ? <Text style={{ fontWeight: '400', color: t.muted }}> · ikhtiyaari</Text> : null}
      </Text>
      <TextInput placeholderTextColor={t.muted} multiline={multiline}
        style={[{ minHeight: multiline ? 120 : 50, borderRadius: Radius.md, borderWidth: 1, borderColor: error ? t.bad : t.line2,
          backgroundColor: t.surface, color: t.ink, fontSize: 16, paddingHorizontal: 14, paddingVertical: multiline ? 12 : 0,
          textAlignVertical: multiline ? 'top' : 'center' }, style as TextStyle]}
        {...rest} />
      {error ? <Text style={{ fontSize: 12.5, color: t.bad }}>{error}</Text> : hint ? <Text style={{ fontSize: 12.5, color: t.muted }}>{hint}</Text> : null}
    </View>
  );
}

/* --------------------------------------------------------------- choices */
export function Segmented<T extends string>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.surface3, borderRadius: 14, padding: 4, gap: 4 }} accessibilityRole="tablist">
      {options.map(([v, l]) => {
        const on = v === value;
        return (
          <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { tap(); onChange(v); }}
            style={{ flex: 1, minHeight: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
              backgroundColor: on ? t.surface : 'transparent', shadowColor: '#000', shadowOpacity: on ? 0.08 : 0, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }}>
            <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: on ? '700' : '600', color: on ? t.ink : t.muted }}>{l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon?: IconName }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => { tap(); onPress(); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42, paddingHorizontal: 14, borderRadius: Radius.pill,
        borderWidth: 1, borderColor: on ? t.pri : t.line2, backgroundColor: on ? t.priSoft : t.surface }}>
      {on ? <Icon name="check" size={15} color={t.pri} width={2.2} /> : icon ? <Icon name={icon} size={15} color={t.muted} /> : null}
      <Text style={{ fontSize: 14, fontWeight: '600', color: on ? t.pri : t.ink2 }}>{label}</Text>
    </Pressable>
  );
}

export function Check({ label, value, onChange }: { label: ReactNode; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => { tap(); onChange(!value); }}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 4 }}>
      <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: value ? t.pri : t.line2, backgroundColor: value ? t.pri : t.surface,
        alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        {value ? <Icon name="check" size={14} color={t.onPri} width={2.4} /> : null}
      </View>
      <Text style={{ flex: 1, fontSize: 14.5, lineHeight: 21, color: t.ink2 }}>{label}</Text>
    </Pressable>
  );
}

/* --------------------------------------------------------------- avatar */
export function Avatar({ name, anon, size = 38 }: { name?: string | null; anon?: boolean; size?: number }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: anon ? t.surface3 : t.priSoft, alignItems: 'center', justifyContent: 'center' }}>
      {anon ? <Icon name="user" size={size * 0.48} color={t.muted} /> : <Text style={{ fontWeight: '800', fontSize: size * 0.34, color: t.pri }}>{initials(name)}</Text>}
    </View>
  );
}

/* --------------------------------------------------------------- layout */
export function Screen({ children, refreshing, onRefresh, pad = true, top = false, footer }: {
  children: ReactNode; refreshing?: boolean; onRefresh?: () => void; pad?: boolean; top?: boolean; footer?: ReactNode;
}) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.pri} colors={[t.pri]} /> : undefined}
        contentContainerStyle={{ paddingTop: top ? ins.top + Space.md : 0, paddingBottom: ins.bottom + 110 }}>
        <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', paddingHorizontal: pad ? Space.xl : 0, gap: Space.xl }}>
          {children}
        </View>
      </ScrollView>
      {footer}
    </View>
  );
}

export function SectionHead({ eyebrow, title, action, onAction }: { eyebrow?: string; title: string; action?: string; onAction?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1, gap: 4 }}>
        {eyebrow ? <Txt v="eyebrow">{eyebrow}</Txt> : null}
        <Txt v="h2">{title}</Txt>
      </View>
      {action ? (
        <Pressable onPress={() => { tap(); onAction?.(); }} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={{ color: t.pri, fontWeight: '700', fontSize: 14 }}>{action}</Text>
          <Icon name="chevron" size={15} color={t.pri} width={2} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Empty({ icon = 'flag', title, text, children }: { icon?: IconName; title: string; text?: string; children?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 30, paddingHorizontal: 12, gap: 10 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: t.priSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={28} color={t.pri} />
      </View>
      <Txt v="h3" center>{title}</Txt>
      {text ? <Txt v="small" center style={{ maxWidth: 320, lineHeight: 19 }}>{text}</Txt> : null}
      {children}
    </View>
  );
}

export function Notice({ text, tone = 'info', icon }: { text: string; tone?: 'info' | 'warn' | 'bad' | 'ok'; icon?: IconName }) {
  const t = useTheme();
  const c = { info: [t.surface2, t.ink2, t.line], warn: [t.warnSoft, t.warn, t.warnSoft], bad: [t.badSoft, t.bad, t.badSoft], ok: [t.priSoft, t.pri, t.priSoft] }[tone];
  return (
    <View style={{ flexDirection: 'row', gap: 10, padding: 13, borderRadius: Radius.md, backgroundColor: c[0], borderWidth: 1, borderColor: c[2] }}>
      <Icon name={icon || (tone === 'bad' || tone === 'warn' ? 'alert' : 'help')} size={18} color={c[1]} />
      <Text style={{ flex: 1, color: c[1], fontSize: 14, lineHeight: 20 }}>{text}</Text>
    </View>
  );
}

export function Row({ children, gap = Space.md, style }: { children: ReactNode; gap?: number; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.line2 }} />;
}

export function KV({ k, v }: { k: string; v?: string | null }) {
  const t = useTheme();
  if (!v) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line2 }}>
      <Text style={{ width: 120, color: t.muted, fontSize: 14 }}>{k}</Text>
      <Text style={{ flex: 1, color: t.ink, fontSize: 14.5, fontWeight: '500' }}>{v}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  btn: { minHeight: 52, borderRadius: Radius.md, overflow: 'hidden', justifyContent: 'center' },
  btnSmall: { paddingHorizontal: 14 },
  btnInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 20 },
  btnText: { fontSize: 16, fontWeight: '700', letterSpacing: 0.1 },
});
