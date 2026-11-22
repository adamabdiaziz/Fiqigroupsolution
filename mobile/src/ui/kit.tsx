/**
 * The Fiqi Group UI kit. Every screen is built from these pieces, so the
 * app reads as one document: serif headlines, plain system text, hairline
 * rules between things instead of boxes around them, and one solid green
 * button per screen. Presses answer with a quick fade and a light haptic,
 * never a bounce.
 */
import * as Haptics from 'expo-haptics';
import { type ReactNode, useEffect } from 'react';
import {
  ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput,
  type TextInputProps, type TextStyle, useColorScheme, View, type ViewStyle,
} from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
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
  else Haptics.selectionAsync().catch(() => {});
};

export const hair = StyleSheet.hairlineWidth;

/* ---------------------------------------------------------------- text */
type TxtVariant = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'small' | 'label' | 'eyebrow' | 'num' | 'numBig' | 'lede' | 'quote';
export function Txt({ v = 'body', color, style, children, numberOfLines, center }: {
  v?: TxtVariant; color?: string; style?: TextStyle | TextStyle[]; children: ReactNode; numberOfLines?: number; center?: boolean;
}) {
  const t = useTheme();
  const base: Record<TxtVariant, TextStyle> = {
    display: { fontFamily: Fonts.serifMed, fontSize: 38, lineHeight: 42, letterSpacing: -0.9, color: t.ink },
    h1: { fontFamily: Fonts.serifMed, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, color: t.ink },
    h2: { fontFamily: Fonts.serifMed, fontSize: 23, lineHeight: 28, letterSpacing: -0.3, color: t.ink },
    h3: { fontSize: 16.5, lineHeight: 22, fontWeight: '600', letterSpacing: -0.1, color: t.ink },
    lede: { fontFamily: Fonts.serifBook, fontSize: 19, lineHeight: 27, color: t.ink2 },
    quote: { fontFamily: Fonts.serifItalic, fontSize: 19, lineHeight: 27, color: t.ink },
    body: { fontSize: 16, lineHeight: 24, color: t.ink2 },
    bodyStrong: { fontSize: 16, lineHeight: 23, fontWeight: '600', color: t.ink },
    small: { fontSize: 13.5, lineHeight: 19, color: t.muted },
    label: { fontSize: 14, lineHeight: 19, fontWeight: '500', color: t.ink2 },
    eyebrow: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.9, textTransform: 'uppercase', color: t.muted },
    num: { fontSize: 15.5, fontWeight: '600', color: t.ink, fontVariant: ['tabular-nums'] },
    numBig: { fontFamily: Fonts.serifMed, fontSize: 44, lineHeight: 48, letterSpacing: -1.2, color: t.ink, fontVariant: ['tabular-nums', 'lining-nums'] },
  };
  return (
    <Text numberOfLines={numberOfLines} style={[base[v], color ? { color } : null, center ? { textAlign: 'center' } : null, style as TextStyle]}>
      {children}
    </Text>
  );
}

/* -------------------------------------------------------------- button */
type BtnKind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
/**
 * primary   — the one action on a screen: solid green.
 * secondary — hairline outline.
 * ghost     — words only, for "see all", "skip".
 * danger    — terracotta, for removing things.
 * gold      — kept for older call sites; it is the primary style.
 */
export function Button({ title, onPress, kind = 'primary', icon, loading, disabled, small, style, full = true, haptic = 'light' }: {
  title: string; onPress?: () => void; kind?: BtnKind; icon?: IconName; loading?: boolean; disabled?: boolean; small?: boolean;
  style?: ViewStyle; full?: boolean; haptic?: 'light' | 'medium' | 'success';
}) {
  const t = useTheme();
  const solid = kind === 'primary' || kind === 'gold' || kind === 'danger';
  const fg = solid ? t.onPri : kind === 'ghost' ? t.pri : t.ink;
  const bg = kind === 'danger' ? t.bad : solid ? t.pri : 'transparent';
  return (
    <View style={[full ? { alignSelf: 'stretch' } : { alignSelf: 'flex-start' }, style]}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={title} disabled={disabled || loading}
        onPress={() => { tap(haptic); onPress?.(); }}
        style={({ pressed }) => [st.btn, small && st.btnSmall, {
          backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.78 : 1,
          borderWidth: kind === 'secondary' ? 1 : 0, borderColor: t.line2,
          paddingHorizontal: kind === 'ghost' ? 4 : small ? 14 : 20,
        }]}>
        {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} width={1.8} /> : null}
        <Text style={[st.btnText, small && { fontSize: 14.5 }, { color: fg }, kind === 'ghost' && { textDecorationLine: 'underline' }]} numberOfLines={1}>{title}</Text>
      </Pressable>
    </View>
  );
}

/* ---------------------------------------------------------------- card */
/** A sheet on the paper: hairline edge, no shadow. Use sparingly — most lists are plain rows. */
export function Card({ children, style, pad = Space.lg, onPress }: { children: ReactNode; style?: ViewStyle | ViewStyle[]; pad?: number; onPress?: () => void; elevated?: boolean }) {
  const t = useTheme();
  const box: ViewStyle = { backgroundColor: t.surface, borderRadius: Radius.lg, borderWidth: hair, borderColor: t.line2, padding: pad };
  if (!onPress) return <View style={[box, style as ViewStyle]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [box, style as ViewStyle, { opacity: pressed ? 0.8 : 1 }]}>
      {children}
    </Pressable>
  );
}

/* ----------------------------------------------------------------- tag */
/** A small label in the colour of its meaning. No pill, no dot. */
export function Tag({ text, tone = 'mute' }: { text: string; tone?: 'ok' | 'warn' | 'bad' | 'info' | 'mute' | 'gold' }) {
  const t = useTheme();
  const c = { ok: [t.priSoft, t.pri], warn: [t.warnSoft, t.warn], bad: [t.badSoft, t.bad], info: [t.surface2, t.ink2], mute: [t.surface2, t.muted], gold: [t.goldSoft, t.gold] }[tone];
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 4, backgroundColor: c[0] }}>
      <Text style={{ fontSize: 12, fontWeight: '600', letterSpacing: 0.2, color: c[1] }}>{text}</Text>
    </View>
  );
}

/* ------------------------------------------------------- progress bar */
/** A thin rule that fills — the ledger, not a game. */
export function Progress({ pct, height = 4, tone }: { pct: number; height?: number; tone?: string }) {
  const t = useTheme();
  const w = useSharedValue(0);
  useEffect(() => { w.set(withTiming(Math.max(1, Math.min(100, pct)), { duration: 700, easing: Easing.out(Easing.quad) })); }, [pct, w]);
  const anim = useAnimatedStyle(() => ({ width: `${w.get()}%` }));
  return (
    <View style={{ height, borderRadius: 1, backgroundColor: t.surface3, overflow: 'hidden' }}
      accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <Animated.View style={[{ height: '100%', backgroundColor: tone || t.priBright }, anim]} />
    </View>
  );
}

/* -------------------------------------------------------------- skeleton */
export function Skeleton({ h = 16, w = '100%', r = 4, style }: { h?: number; w?: number | `${number}%`; r?: number; style?: ViewStyle }) {
  const t = useTheme();
  const o = useSharedValue(0.6);
  useEffect(() => { o.set(withRepeat(withSequence(withTiming(1, { duration: 800 }), withTiming(0.6, { duration: 800 })), -1)); }, [o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.get() }));
  return <Animated.View style={[{ height: h, width: w, borderRadius: r, backgroundColor: t.surface3 }, anim, style]} />;
}

/* ---------------------------------------------------------------- field */
export function Field({ label, hint, optional, error, multiline, style, ...rest }: TextInputProps & { label: string; hint?: string; optional?: boolean; error?: string | null }) {
  const t = useTheme();
  return (
    <View style={{ gap: 7 }}>
      <Text style={{ fontSize: 14, fontWeight: '500', color: t.ink }}>
        {label}{optional ? <Text style={{ fontWeight: '400', color: t.muted }}>  ikhtiyaari</Text> : null}
      </Text>
      <TextInput placeholderTextColor={t.muted} multiline={multiline}
        style={[{ minHeight: multiline ? 120 : 50, borderRadius: Radius.md, borderWidth: 1, borderColor: error ? t.bad : t.line2,
          backgroundColor: t.surface, color: t.ink, fontSize: 16.5, paddingHorizontal: 14, paddingVertical: multiline ? 12 : 0,
          textAlignVertical: multiline ? 'top' : 'center' }, style as TextStyle]}
        {...rest} />
      {error ? <Text style={{ fontSize: 13, color: t.bad }}>{error}</Text> : hint ? <Text style={{ fontSize: 13, lineHeight: 18, color: t.muted }}>{hint}</Text> : null}
    </View>
  );
}

/* --------------------------------------------------------------- choices */
/** Text tabs with an ink underline under the chosen one. */
export function Segmented<T extends string>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 22, borderBottomWidth: hair, borderBottomColor: t.line2 }} accessibilityRole="tablist">
      {options.map(([v, l]) => {
        const on = v === value;
        return (
          <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { tap(); onChange(v); }} hitSlop={6}
            style={{ paddingVertical: 11, marginBottom: -hair, borderBottomWidth: 2, borderBottomColor: on ? t.ink : 'transparent' }}>
            <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: on ? '600' : '400', color: on ? t.ink : t.muted }}>{l}</Text>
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
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 38, paddingHorizontal: 14, borderRadius: Radius.pill,
        borderWidth: 1, borderColor: on ? t.ink : t.line2, backgroundColor: on ? t.ink : 'transparent', opacity: pressed ? 0.8 : 1 })}>
      {icon && !on ? <Icon name={icon} size={15} color={t.muted} /> : null}
      <Text style={{ fontSize: 14.5, fontWeight: '500', color: on ? t.bg : t.ink2 }}>{label}</Text>
    </Pressable>
  );
}

export function Check({ label, value, onChange }: { label: ReactNode; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => { tap(); onChange(!value); }}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 4 }}>
      <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 1.5, borderColor: value ? t.pri : t.line2, backgroundColor: value ? t.pri : t.surface,
        alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        {value ? <Icon name="check" size={14} color={t.onPri} width={2.4} /> : null}
      </View>
      <Text style={{ flex: 1, fontSize: 15, lineHeight: 22, color: t.ink2 }}>{label}</Text>
    </Pressable>
  );
}

/* --------------------------------------------------------------- avatar */
export function Avatar({ name, anon, size = 38 }: { name?: string | null; anon?: boolean; size?: number }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.surface2, borderWidth: hair, borderColor: t.line2, alignItems: 'center', justifyContent: 'center' }}>
      {anon ? <Icon name="user" size={size * 0.46} color={t.muted} /> : <Text style={{ fontFamily: Fonts.serifMed, fontSize: size * 0.4, color: t.ink2 }}>{initials(name)}</Text>}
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
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.muted} colors={[t.pri]} /> : undefined}
        contentContainerStyle={{ paddingTop: top ? ins.top + Space.md : 0, paddingBottom: Space.huge + (footer ? 80 : 0) }}>
        <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', paddingHorizontal: pad ? Space.xl : 0, gap: Space.xl }}>
          {children}
        </View>
      </ScrollView>
      {footer}
    </View>
  );
}

/** A section opens with a hairline rule, a small label and a serif title. */
export function SectionHead({ eyebrow, title, action, onAction }: { eyebrow?: string; title: string; action?: string; onAction?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ borderTopWidth: hair, borderTopColor: t.line2, paddingTop: Space.md, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        {eyebrow ? <Txt v="eyebrow">{eyebrow}</Txt> : <View />}
        {action ? (
          <Pressable onPress={() => { tap(); onAction?.(); }} hitSlop={12} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Text style={{ color: t.ink, fontWeight: '500', fontSize: 14 }}>{action}</Text>
            <Icon name="chevron" size={14} color={t.muted} width={1.8} />
          </Pressable>
        ) : null}
      </View>
      <Txt v="h2">{title}</Txt>
    </View>
  );
}

export function Empty({ icon = 'flag', title, text, children }: { icon?: IconName; title: string; text?: string; children?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ paddingVertical: 28, gap: 8 }}>
      <Icon name={icon} size={22} color={t.muted} />
      <Txt v="h3">{title}</Txt>
      {text ? <Txt v="small" style={{ maxWidth: 360 }}>{text}</Txt> : null}
      {children}
    </View>
  );
}

/** A note set off by a rule in the margin, like an annotation. */
export function Notice({ text, tone = 'info', icon }: { text: string; tone?: 'info' | 'warn' | 'bad' | 'ok'; icon?: IconName }) {
  const t = useTheme();
  const c = { info: [t.line2, t.ink2], warn: [t.warn, t.ink2], bad: [t.bad, t.bad], ok: [t.pri, t.ink2] }[tone];
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 4, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: c[0] }}>
      {icon ? <Icon name={icon} size={17} color={c[1]} /> : null}
      <Text style={{ flex: 1, color: c[1], fontSize: 14.5, lineHeight: 21 }}>{text}</Text>
    </View>
  );
}

export function Row({ children, gap = Space.md, style }: { children: ReactNode; gap?: number; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: hair, backgroundColor: t.line2 }} />;
}

export function KV({ k, v }: { k: string; v?: string | null }) {
  const t = useTheme();
  if (!v) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 11, borderTopWidth: hair, borderTopColor: t.line2 }}>
      <Text style={{ width: 120, color: t.muted, fontSize: 14 }}>{k}</Text>
      <Text style={{ flex: 1, color: t.ink, fontSize: 15 }}>{v}</Text>
    </View>
  );
}

/** A tappable list row: title, optional detail, chevron. Lists are rows, not cards. */
export function ListRow({ title, sub, right, onPress, icon, first }: { title: string; sub?: string | null; right?: ReactNode; onPress?: () => void; icon?: IconName; first?: boolean }) {
  const t = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderTopWidth: first ? 0 : hair, borderTopColor: t.line2 }}>
      {icon ? <Icon name={icon} size={20} color={t.ink2} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontSize: 16, color: t.ink }}>{title}</Text>
        {sub ? <Text numberOfLines={2} style={{ fontSize: 13.5, lineHeight: 19, color: t.muted }}>{sub}</Text> : null}
      </View>
      {right}
      {onPress ? <Icon name="chevron" size={16} color={t.muted} width={1.7} /> : null}
    </View>
  );
  if (!onPress) return body;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => { tap(); onPress(); }} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>{body}</Pressable>;
}

const st = StyleSheet.create({
  btn: { minHeight: 50, borderRadius: Radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  btnSmall: { minHeight: 40 },
  btnText: { fontSize: 16, fontWeight: '600', letterSpacing: 0 },
});
