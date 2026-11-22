/**
 * The Fiqi Group UI kit — bright and tactile. Everything you can press has
 * a solid darker edge underneath that closes when pressed, so a tap feels
 * physical (no springs, no glows). Rounded Nunito for headings, figures and
 * buttons; the phone's own font for running text. One green action per
 * screen; colour elsewhere carries meaning (category, status, money).
 */
import * as Haptics from 'expo-haptics';
import { type ReactNode, useEffect } from 'react';
import {
  ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput,
  type TextInputProps, type TextStyle, View, type ViewStyle,
} from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { catColor, Colors, Edge, Fonts, MaxWidth, Radius, Space, type Palette } from '@/constants/theme';
import { initials } from '@/lib/format';
import { Icon, type IconName } from './icon';

/** The app is always light, whatever the phone is set to. */
export function useTheme(): Palette & { dark: boolean } {
  return { ...Colors.light, dark: false };
}

export const tap = (kind: 'light' | 'medium' | 'success' | 'warning' = 'light') => {
  if (Platform.OS === 'web') return;
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else if (kind === 'warning') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

export const hair = StyleSheet.hairlineWidth;

/* ------------------------------------------------------------ tactile */
/**
 * A pressable block with a solid edge underneath. Pressing moves the face
 * down onto the edge; the outer height never changes, so nothing jumps.
 */
export function Tactile({ children, onPress, color, edge, border, radius = Radius.lg, style, inner, disabled, label, role = 'button', haptic = 'light', depth = Edge }: {
  children: ReactNode; onPress?: () => void; color: string; edge: string; border?: string; radius?: number; style?: ViewStyle | ViewStyle[];
  inner?: ViewStyle; disabled?: boolean; label?: string; role?: 'button' | 'link' | 'tab' | 'checkbox'; haptic?: 'light' | 'medium' | 'success'; depth?: number;
}) {
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={label} disabled={disabled || !onPress}
      onPress={() => { tap(haptic); onPress?.(); }} style={[{ opacity: disabled ? 0.5 : 1 }, style as ViewStyle]}>
      {({ pressed }) => (
        <View style={{ paddingTop: pressed ? depth : 0, borderRadius: radius }}>
          <View style={[{ backgroundColor: color, borderRadius: radius, borderColor: border || edge, borderWidth: border ? 2 : 0,
            borderBottomWidth: (border ? 2 : 0) + (pressed ? 0 : depth), borderBottomColor: edge, overflow: 'hidden' }, inner]}>
            {children}
          </View>
        </View>
      )}
    </Pressable>
  );
}

/* ---------------------------------------------------------------- text */
type TxtVariant = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'small' | 'label' | 'eyebrow' | 'num' | 'numBig' | 'lede' | 'quote';
export function Txt({ v = 'body', color, style, children, numberOfLines, center }: {
  v?: TxtVariant; color?: string; style?: TextStyle | TextStyle[]; children: ReactNode; numberOfLines?: number; center?: boolean;
}) {
  const t = useTheme();
  const base: Record<TxtVariant, TextStyle> = {
    display: { fontFamily: Fonts.black, fontSize: 34, lineHeight: 39, letterSpacing: -0.6, color: t.ink },
    h1: { fontFamily: Fonts.heavy, fontSize: 27, lineHeight: 32, letterSpacing: -0.4, color: t.ink },
    h2: { fontFamily: Fonts.heavy, fontSize: 21, lineHeight: 26, letterSpacing: -0.2, color: t.ink },
    h3: { fontFamily: Fonts.heavy, fontSize: 17, lineHeight: 22, color: t.ink },
    lede: { fontSize: 17, lineHeight: 25, color: t.ink2 },
    quote: { fontFamily: Fonts.serifItalic, fontSize: 17, lineHeight: 25, color: t.ink },
    body: { fontSize: 16, lineHeight: 24, color: t.ink2 },
    bodyStrong: { fontFamily: Fonts.bold, fontSize: 16, lineHeight: 23, color: t.ink },
    small: { fontSize: 13.5, lineHeight: 19, color: t.muted },
    label: { fontFamily: Fonts.bold, fontSize: 14.5, lineHeight: 19, color: t.ink2 },
    eyebrow: { fontFamily: Fonts.heavy, fontSize: 12.5, lineHeight: 16, letterSpacing: 0.8, textTransform: 'uppercase', color: t.muted },
    num: { fontFamily: Fonts.heavy, fontSize: 16, color: t.ink, fontVariant: ['tabular-nums'] },
    numBig: { fontFamily: Fonts.black, fontSize: 40, lineHeight: 46, letterSpacing: -1, color: t.ink, fontVariant: ['tabular-nums'] },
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
 * primary   — the one main action: Fiqi green.
 * gold      — the warm accent for a second strong action (e.g. on photos).
 * secondary — white with a grey edge.
 * ghost     — words only.
 * danger    — red, for removing things.
 */
export function Button({ title, onPress, kind = 'primary', icon, loading, disabled, small, style, full = true, haptic = 'light' }: {
  title: string; onPress?: () => void; kind?: BtnKind; icon?: IconName; loading?: boolean; disabled?: boolean; small?: boolean;
  style?: ViewStyle; full?: boolean; haptic?: 'light' | 'medium' | 'success';
}) {
  const t = useTheme();
  const look = {
    primary: { bg: t.pri, edge: t.priDeep, fg: t.onPri, border: undefined },
    gold: { bg: t.goldBright, edge: t.goldDeep, fg: t.ink, border: undefined },
    secondary: { bg: t.surface, edge: t.line2, fg: t.pri2, border: t.line2 },
    danger: { bg: t.badBright, edge: '#B32D35', fg: '#FFFFFF', border: undefined },
    ghost: { bg: 'transparent', edge: 'transparent', fg: t.pri2, border: undefined },
  }[kind];
  const body = (
    <View style={[st.btn, small && st.btnSmall]}>
      {loading ? <ActivityIndicator color={look.fg} /> : icon ? <Icon name={icon} size={small ? 17 : 19} color={look.fg} width={2.2} /> : null}
      <Text style={[st.btnText, small && { fontSize: 15 }, { color: look.fg }]} numberOfLines={1}>{title}</Text>
    </View>
  );
  const wrap: ViewStyle = full ? { alignSelf: 'stretch' } : { alignSelf: 'flex-start' };
  if (kind === 'ghost') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled || loading} onPress={() => { tap(haptic); onPress?.(); }}
        style={({ pressed }) => [wrap, { opacity: disabled ? 0.45 : pressed ? 0.6 : 1 }, style]}>
        {body}
      </Pressable>
    );
  }
  return (
    <Tactile onPress={onPress} disabled={disabled || loading} color={look.bg} edge={look.edge} border={look.border} radius={Radius.md}
      label={title} haptic={haptic} style={[wrap, style as ViewStyle]}>
      {body}
    </Tactile>
  );
}

/* ---------------------------------------------------------------- card */
/** A white card with a soft border and a thicker bottom edge; pressable cards press down. */
export function Card({ children, style, pad = Space.lg, onPress }: { children: ReactNode; style?: ViewStyle | ViewStyle[]; pad?: number; onPress?: () => void; elevated?: boolean }) {
  const t = useTheme();
  if (!onPress) {
    return <View style={[{ backgroundColor: t.surface, borderRadius: Radius.lg, borderWidth: 2, borderColor: t.line, borderBottomWidth: 2 + Edge, padding: pad }, style as ViewStyle]}>{children}</View>;
  }
  return (
    <Tactile onPress={onPress} color={t.surface} edge={t.line} border={t.line} radius={Radius.lg} inner={{ padding: pad, ...(StyleSheet.flatten(style) || {}) }}>
      {children}
    </Tactile>
  );
}

/* ----------------------------------------------------------------- tag */
export function Tag({ text, tone = 'mute' }: { text: string; tone?: 'ok' | 'warn' | 'bad' | 'info' | 'mute' | 'gold' }) {
  const t = useTheme();
  const c = { ok: [t.priSoft, t.pri2], warn: [t.warnSoft, t.warn], bad: [t.badSoft, t.bad], info: ['#E3F1FC', '#13649F'], mute: [t.surface2, t.muted], gold: [t.goldSoft, t.gold] }[tone];
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.pill, backgroundColor: c[0] }}>
      <Text style={{ fontFamily: Fonts.heavy, fontSize: 12.5, color: c[1] }}>{text}</Text>
    </View>
  );
}

/* ------------------------------------------------------- progress bar */
/** A thick rounded bar with a light highlight along the fill. */
export function Progress({ pct, height = 12, tone }: { pct: number; height?: number; tone?: string }) {
  const t = useTheme();
  // Start at the true value so the bar is right on the first frame (a
  // from-zero fill could be left empty if the first animation frame never
  // runs); later changes animate.
  const target = Math.max(4, Math.min(100, pct));
  const w = useSharedValue(target);
  useEffect(() => { w.set(withTiming(target, { duration: 600, easing: Easing.out(Easing.cubic) })); }, [target, w]);
  const anim = useAnimatedStyle(() => ({ width: `${w.get()}%` }));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: t.surface3, overflow: 'hidden' }}
      accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <Animated.View style={[{ height: '100%', borderRadius: height / 2, backgroundColor: tone || t.priBright }, anim]}>
        {height >= 10 ? <View style={{ position: 'absolute', top: height * 0.22, left: height * 0.5, right: height * 0.5, height: Math.max(2, height * 0.22), borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.32)' }} /> : null}
      </Animated.View>
    </View>
  );
}

/* -------------------------------------------------------------- skeleton */
export function Skeleton({ h = 16, w = '100%', r = Radius.md, style }: { h?: number; w?: number | `${number}%`; r?: number; style?: ViewStyle }) {
  const t = useTheme();
  const o = useSharedValue(0.6);
  useEffect(() => { o.set(withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0.6, { duration: 700 })), -1)); }, [o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.get() }));
  return <Animated.View style={[{ height: h, width: w, borderRadius: r, backgroundColor: t.surface2 }, anim, style]} />;
}

/* ---------------------------------------------------------------- field */
export function Field({ label, hint, optional, error, multiline, style, ...rest }: TextInputProps & { label: string; hint?: string; optional?: boolean; error?: string | null }) {
  const t = useTheme();
  return (
    <View style={{ gap: 7 }}>
      <Text style={{ fontFamily: Fonts.bold, fontSize: 15, color: t.ink }}>
        {label}{optional ? <Text style={{ fontFamily: Fonts.semi, color: t.muted }}>  (ikhtiyaari)</Text> : null}
      </Text>
      <TextInput placeholderTextColor={t.muted} multiline={multiline}
        style={[{ minHeight: multiline ? 120 : 52, borderRadius: Radius.md, borderWidth: 2, borderColor: error ? t.bad : t.line,
          backgroundColor: t.surface2, color: t.ink, fontSize: 16.5, paddingHorizontal: 15, paddingVertical: multiline ? 12 : 0,
          textAlignVertical: multiline ? 'top' : 'center' }, style as TextStyle]}
        {...rest} />
      {error ? <Text style={{ fontSize: 13, color: t.bad }}>{error}</Text> : hint ? <Text style={{ fontSize: 13, lineHeight: 18, color: t.muted }}>{hint}</Text> : null}
    </View>
  );
}

/* --------------------------------------------------------------- choices */
/** A rounded switcher: the chosen option is a raised white key. */
export function Segmented<T extends string>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.surface2, borderRadius: Radius.md, padding: 4, gap: 4 }} accessibilityRole="tablist">
      {options.map(([v, l]) => {
        const on = v === value;
        return (
          <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { tap(); onChange(v); }}
            style={{ flex: 1, minHeight: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6,
              backgroundColor: on ? t.surface : 'transparent', borderWidth: on ? 2 : 0, borderBottomWidth: on ? 4 : 0, borderColor: t.line }}>
            <Text numberOfLines={1} style={{ fontFamily: on ? Fonts.heavy : Fonts.bold, fontSize: 14, color: on ? t.pri2 : t.muted }}>{l}</Text>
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
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42, paddingHorizontal: 15, borderRadius: Radius.pill,
        borderWidth: 2, borderColor: on ? t.pri : t.line, backgroundColor: on ? t.priSoft : t.surface, opacity: pressed ? 0.8 : 1 })}>
      {on ? <Icon name="check" size={15} color={t.pri2} width={2.6} /> : icon ? <Icon name={icon} size={15} color={t.muted} /> : null}
      <Text style={{ fontFamily: Fonts.bold, fontSize: 14.5, color: on ? t.pri2 : t.ink2 }}>{label}</Text>
    </Pressable>
  );
}

export function Check({ label, value, onChange }: { label: ReactNode; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => { tap(); onChange(!value); }}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 4 }}>
      <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderBottomWidth: 3, borderColor: value ? t.priDeep : t.line2, backgroundColor: value ? t.pri : t.surface,
        alignItems: 'center', justifyContent: 'center' }}>
        {value ? <Icon name="check" size={15} color={t.onPri} width={3} /> : null}
      </View>
      <Text style={{ flex: 1, fontSize: 15.5, lineHeight: 23, color: t.ink2 }}>{label}</Text>
    </Pressable>
  );
}

/* --------------------------------------------------------------- avatar */
const AV = ['Biyo', 'Caafimaad', 'Cunto', 'Hoy', 'Waxbarasho', 'Kale'];
export function Avatar({ name, anon, size = 40 }: { name?: string | null; anon?: boolean; size?: number }) {
  const t = useTheme();
  const k = AV[(name || '?').split('').reduce((s, ch) => s + ch.charCodeAt(0), 0) % AV.length];
  const cc = catColor(k);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: anon ? t.surface2 : cc.soft, alignItems: 'center', justifyContent: 'center' }}>
      {anon ? <Icon name="user" size={size * 0.46} color={t.muted} /> : <Text style={{ fontFamily: Fonts.heavy, fontSize: size * 0.38, color: cc.edge }}>{initials(name)}</Text>}
    </View>
  );
}

/** A solid colour tile with a white line icon and its darker edge. */
export function IconTile({ icon, cat, size = 44, color, edge }: { icon: IconName; cat?: string; size?: number; color?: string; edge?: string }) {
  const cc = catColor(cat);
  return (
    <View style={{ width: size, height: size + 3, borderRadius: size * 0.32, backgroundColor: edge || cc.edge }}>
      <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: color || cc.c, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={size * 0.5} color="#FFFFFF" width={2.2} />
      </View>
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
        contentContainerStyle={{ paddingTop: top ? ins.top + Space.md : 0, paddingBottom: Space.huge + (footer ? 80 : 0) }}>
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
      <View style={{ flex: 1, gap: 3 }}>
        {eyebrow ? <Txt v="eyebrow">{eyebrow}</Txt> : null}
        <Txt v="h2">{title}</Txt>
      </View>
      {action ? (
        <Pressable onPress={() => { tap(); onAction?.(); }} hitSlop={10} accessibilityRole="link"
          style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.pill, backgroundColor: pressed ? t.priSoft : t.priTint })}>
          <Text style={{ fontFamily: Fonts.heavy, color: t.pri2, fontSize: 14 }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Empty({ icon = 'flag', title, text, children }: { icon?: IconName; title: string; text?: string; children?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 30, paddingHorizontal: 12, gap: 10 }}>
      <IconTile icon={icon} size={60} />
      <Txt v="h3" center>{title}</Txt>
      {text ? <Txt v="small" center style={{ maxWidth: 320 }}>{text}</Txt> : null}
      {children}
    </View>
  );
}

export function Notice({ text, tone = 'info', icon }: { text: string; tone?: 'info' | 'warn' | 'bad' | 'ok'; icon?: IconName }) {
  const t = useTheme();
  const c = { info: [t.surface2, t.ink2], warn: [t.warnSoft, t.warn], bad: [t.badSoft, t.bad], ok: [t.priSoft, t.pri2] }[tone];
  return (
    <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: Radius.md, backgroundColor: c[0] }}>
      <Icon name={icon || (tone === 'bad' || tone === 'warn' ? 'alert' : tone === 'ok' ? 'checkCircle' : 'help')} size={19} color={c[1]} />
      <Text style={{ flex: 1, color: c[1], fontSize: 14.5, lineHeight: 21 }}>{text}</Text>
    </View>
  );
}

export function Row({ children, gap = Space.md, style }: { children: ReactNode; gap?: number; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: 2, backgroundColor: t.line, borderRadius: 1 }} />;
}

export function KV({ k, v }: { k: string; v?: string | null }) {
  const t = useTheme();
  if (!v) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 11, borderTopWidth: 1, borderTopColor: t.line }}>
      <Text style={{ width: 120, color: t.muted, fontSize: 14 }}>{k}</Text>
      <Text style={{ flex: 1, color: t.ink, fontSize: 15, fontFamily: Fonts.bold }}>{v}</Text>
    </View>
  );
}

/** A tappable row with a soft icon tile, title, detail and chevron. */
export function ListRow({ title, sub, right, onPress, icon, first, tint }: { title: string; sub?: string | null; right?: ReactNode; onPress?: () => void; icon?: IconName; first?: boolean; tint?: string }) {
  const t = useTheme();
  const cc = tint ? catColor(tint) : null;
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: t.line }}>
      {icon ? (
        <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: cc ? cc.soft : t.priTint, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={20} color={cc ? cc.edge : t.pri2} width={2} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: Fonts.bold, fontSize: 16, color: t.ink }}>{title}</Text>
        {sub ? <Text numberOfLines={2} style={{ fontSize: 13.5, lineHeight: 19, color: t.muted }}>{sub}</Text> : null}
      </View>
      {right}
      {onPress ? <Icon name="chevron" size={17} color={t.line2} width={2.4} /> : null}
    </View>
  );
  if (!onPress) return body;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => { tap(); onPress(); }} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>{body}</Pressable>;
}

const st = StyleSheet.create({
  btn: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 20 },
  btnSmall: { minHeight: 42, paddingHorizontal: 14 },
  btnText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 17, letterSpacing: 0.1 },
});
