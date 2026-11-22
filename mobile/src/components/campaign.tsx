/**
 * Campaigns, gifts and figures, set like a newspaper's ledger page: a lead
 * story with a real photograph and a caption, then compact rows with a
 * thumbnail, a thin progress rule and tabular figures. No badges on photos,
 * no coloured category chips, no gradient scrims over faces.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Fonts, Space } from '@/constants/theme';
import { type Campaign, type Gift, publicFile } from '@/lib/api';
import { ago, money, moneyShort } from '@/lib/format';
import { hair, Progress, Tag, tap, Txt, useTheme } from '@/ui/kit';

export const coverFor = (c: Pick<Campaign, 'cover_url' | 'category'>) =>
  publicFile(c.cover_url) ? { uri: publicFile(c.cover_url)! } : null;

/**
 * The campaign's own photograph. A campaign without one gets a quiet
 * typographic plate with its category — never a stock photo, which would
 * pass an unrelated picture off as this campaign.
 */
export function Cover({ c }: { c: Pick<Campaign, 'cover_url' | 'category'> }) {
  const t = useTheme();
  const [failed, setFailed] = useState(false);
  const src = coverFor(c);
  if (!src || failed) {
    return (
      <View style={{ flex: 1, width: '100%', height: '100%', backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center', padding: 8 }}>
        <Text numberOfLines={2} adjustsFontSizeToFit style={{ fontFamily: Fonts.serifItalic, fontSize: 20, color: t.muted, textAlign: 'center' }}>{c.category}</Text>
      </View>
    );
  }
  return <Image source={src} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} onError={() => setFailed(true)} />;
}

/** Photo credit under an image, the way a paper does it. */
export function Caption({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={{ fontFamily: Fonts.serifItalic, fontSize: 12.5, lineHeight: 17, color: t.muted, marginTop: 7 }}>{children}</Text>;
}

const open = (c: Campaign) => router.push({ pathname: '/olole/[slug]', params: { slug: c.slug } });

function Figures({ c }: { c: Campaign }) {
  const t = useTheme();
  const goal = Number(c.goal_amount || 0);
  const raised = Number(c.total_raised || 0);
  const pct = goal ? Math.min(100, (raised / goal) * 100) : 0;
  return (
    <View style={{ gap: 8 }}>
      {goal ? <Progress pct={pct} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: t.ink, fontVariant: ['tabular-nums'] }}>{moneyShort(raised, c.currency)}</Text>
        <Text style={{ fontSize: 13.5, color: t.muted, fontVariant: ['tabular-nums'] }}>
          {goal ? `ee ${moneyShort(goal, c.currency)}` : 'la helay'} · {c.contributor_count} tabaruc
          {c.status === 'furan' && c.days_left != null ? ` · ${c.days_left} maalmood` : ''}
        </Text>
      </View>
    </View>
  );
}

/**
 * lead — the top story: full-width photo, caption-free (the campaign's own
 * cover), serif headline, summary, figures.
 * default — a compact row with a square thumbnail.
 */
export function CampaignCard({ c, lead, first }: { c: Campaign; lead?: boolean; wide?: boolean; first?: boolean }) {
  const t = useTheme();
  const closed = c.status !== 'furan';
  const kicker = [c.category, c.location].filter(Boolean).join(' · ');
  if (lead) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={c.title} onPress={() => { tap(); open(c); }} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, gap: 12 })}>
        <View style={{ aspectRatio: 3 / 2, borderRadius: 4, overflow: 'hidden', backgroundColor: t.surface3 }}><Cover c={c} /></View>
        <View style={{ gap: 6 }}>
          <Text style={{ fontSize: 12, fontWeight: '600', letterSpacing: 0.9, textTransform: 'uppercase', color: closed ? t.muted : t.pri }}>{closed ? 'La xiray' : kicker}</Text>
          <Txt v="h1" style={{ fontSize: 27, lineHeight: 31 }}>{c.title}</Txt>
          {c.summary ? <Txt v="body" numberOfLines={3}>{c.summary}</Txt> : null}
        </View>
        <Figures c={c} />
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={c.title} onPress={() => { tap(); open(c); }}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, flexDirection: 'row', gap: 14, paddingVertical: Space.lg, borderTopWidth: first ? 0 : hair, borderTopColor: t.line2 })}>
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <Text numberOfLines={1} style={{ fontSize: 11.5, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase', color: closed ? t.muted : t.pri }}>{closed ? 'La xiray' : kicker}</Text>
        <Text numberOfLines={2} style={{ fontFamily: Fonts.serifMed, fontSize: 19, lineHeight: 23, color: t.ink, letterSpacing: -0.2 }}>{c.title}</Text>
        <View style={{ marginTop: 4 }}><Figures c={c} /></View>
      </View>
      <View style={{ width: 92, height: 92, borderRadius: 4, overflow: 'hidden', backgroundColor: t.surface3 }}><Cover c={c} /></View>
    </Pressable>
  );
}

export const dedLine = (g: Pick<Gift, 'dedication_kind' | 'dedication_name'>) =>
  g.dedication_name ? `${g.dedication_kind === 'xus' ? 'xuska' : 'sharafta'} ${g.dedication_name}` : null;

/** One line of the ledger: who, for what, when — and the amount, aligned right. */
export function GiftRow({ g, sub, first }: { g: Gift; sub?: string; first?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 12, borderTopWidth: first ? 0 : hair, borderTopColor: t.line2 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontSize: 15.5, color: t.ink }}>{g.display_name}</Text>
        <Text numberOfLines={1} style={{ fontSize: 13, color: t.muted }}>{[sub, dedLine(g), ago(g.created_at)].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text style={{ fontSize: 15.5, fontWeight: '600', color: t.ink, fontVariant: ['tabular-nums'] }}>{money(g.amount, g.currency)}</Text>
    </View>
  );
}

/** A figure that settles from zero once, quickly and without overshoot. */
export function CountUp({ value, currency = 'USD', style }: { value: number; currency?: string; style?: object }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = Date.now();
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / 700);
      setV(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // If frames are paused (background tab, low-power mode), still land on the true figure.
    const done = setTimeout(() => setV(value), 900);
    return () => { cancelAnimationFrame(raf); clearTimeout(done); };
  }, [value]);
  return <Text style={style}>{moneyShort(v, currency)}</Text>;
}

/** A small steady dot for "live" lists — no pulsing ring. */
export function LiveDot() {
  const t = useTheme();
  return <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: t.priBright }} />;
}

export function StatusTag({ c }: { c: Campaign }) {
  return c.status === 'furan' ? <Tag text="Furan" tone="ok" /> : <Tag text="La xiray" tone="mute" />;
}
