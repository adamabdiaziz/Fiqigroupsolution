/** Campaign card, gift row, count-up figure and the live pulse — shared by several screens. */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { catColor, Radius, Space } from '@/constants/theme';
import { type Campaign, type Gift, publicFile } from '@/lib/api';
import { ago, money, moneyShort } from '@/lib/format';
import { Icon } from '@/ui/icon';
import { Avatar, Card, Progress, Tag, Txt, useTheme } from '@/ui/kit';

const FALLBACK: Record<string, number> = {
  Biyo: require('@/assets/images/photos/biyo-qaadid.webp'),
  Caafimaad: require('@/assets/images/photos/kaalmo-caafimaad.webp'),
  Hoy: require('@/assets/images/photos/hoy-barakac.webp'),
};
export const coverFor = (c: Pick<Campaign, 'cover_url' | 'category'>) =>
  publicFile(c.cover_url) ? { uri: publicFile(c.cover_url)! } : (FALLBACK[c.category] ?? require('@/assets/images/photos/hero.webp'));

/** A cover that falls back to a category photo if the image cannot be loaded. */
export function Cover({ c }: { c: Pick<Campaign, 'cover_url' | 'category'> }) {
  const [failed, setFailed] = useState(false);
  const src = failed ? (FALLBACK[c.category] ?? require('@/assets/images/photos/hero.webp')) : coverFor(c);
  return <Image source={src} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={250} onError={() => setFailed(true)} />;
}

export function CampaignCard({ c, wide }: { c: Campaign; wide?: boolean }) {
  const t = useTheme();
  const goal = Number(c.goal_amount || 0);
  const raised = Number(c.total_raised || 0);
  const pct = goal ? Math.min(100, (raised / goal) * 100) : 0;
  const closed = c.status !== 'furan';
  return (
    <Card pad={0} elevated onPress={() => router.push({ pathname: '/olole/[slug]', params: { slug: c.slug } })}
      style={{ width: wide ? 300 : undefined, overflow: 'hidden' }}>
      <View style={{ height: wide ? 150 : 170, backgroundColor: t.surface3 }}>
        <Cover c={c} />
        <LinearGradient colors={['transparent', 'rgba(8,20,15,0.55)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 80 }} />
        <View style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', gap: 6 }}>
          <View style={{ backgroundColor: closed ? 'rgba(255,255,255,0.92)' : catColor(c.category).c, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: closed ? '#0B1F17' : '#fff' }}>{closed ? 'La xiray' : c.category}</Text>
          </View>
        </View>
        {c.days_left != null && !closed ? (
          <View style={{ position: 'absolute', bottom: 10, right: 12, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name="clock" size={13} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 12.5, fontWeight: '700' }}>{c.days_left} maalmood</Text>
          </View>
        ) : null}
      </View>
      <View style={{ padding: Space.lg, gap: 10 }}>
        <Txt v="h3" numberOfLines={2}>{c.title}</Txt>
        {c.summary && !wide ? <Txt v="small" numberOfLines={2}>{c.summary}</Txt> : null}
        {goal ? <Progress pct={pct} height={8} tone={catColor(c.category).c} /> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Txt v="num" style={{ fontSize: 16 }}>{moneyShort(raised, c.currency)}</Txt>
          <Txt v="small">{goal ? `${Math.round(pct)}% ee ${moneyShort(goal, c.currency)}` : `${c.contributor_count} tabaruc`}</Txt>
        </View>
      </View>
    </Card>
  );
}

export const dedLine = (g: Pick<Gift, 'dedication_kind' | 'dedication_name'>) =>
  g.dedication_name ? `${g.dedication_kind === 'xus' ? 'xuska' : 'sharafta'} ${g.dedication_name}` : null;

export function GiftRow({ g, sub }: { g: Gift; sub?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 }}>
      <Avatar name={g.display_name} anon={g.is_anonymous} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: t.ink }}>{g.display_name}</Text>
        <Text numberOfLines={1} style={{ fontSize: 12.5, color: t.muted }}>{[sub, dedLine(g), ago(g.created_at)].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text style={{ fontSize: 15, fontWeight: '800', color: t.pri, fontVariant: ['tabular-nums'] }}>{money(g.amount, g.currency)}</Text>
    </View>
  );
}

/** A figure that counts up from zero once, easing out. */
export function CountUp({ value, currency = 'USD', style }: { value: number; currency?: string; style?: object }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = Date.now();
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / 1100);
      setV(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // If frames are paused (background tab, low-power mode), still land on the true figure.
    const done = setTimeout(() => setV(value), 1400);
    return () => { cancelAnimationFrame(raf); clearTimeout(done); };
  }, [value]);
  return <Text style={style}>{moneyShort(v, currency)}</Text>;
}

export function LiveDot() {
  const s = useSharedValue(0);
  useEffect(() => { s.value = withRepeat(withTiming(1, { duration: 1600 }), -1, false); }, [s]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 1 + s.value * 1.6 }], opacity: 0.5 * (1 - s.value) }));
  return (
    <View style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: '#2F8F62' }, ring]} />
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#2F8F62' }} />
    </View>
  );
}

export function StatusTag({ c }: { c: Campaign }) {
  return c.status === 'furan' ? <Tag text="Furan" tone="ok" /> : <Tag text="La xiray" tone="mute" />;
}
