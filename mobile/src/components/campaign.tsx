/**
 * Campaigns, gifts and figures in the bright, tactile style: big rounded
 * photo cards that press down, a solid category label, a thick progress
 * bar and bold figures. A campaign without its own photo gets a solid
 * colour plate with its category icon — never an unrelated stock photo.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { catColor, Fonts, Radius, Space } from '@/constants/theme';
import { type Campaign, type Gift, publicFile } from '@/lib/api';
import { ago, money, moneyShort } from '@/lib/format';
import { Icon, type IconName } from '@/ui/icon';
import { Avatar, Progress, Tactile, Tag, Txt, useTheme } from '@/ui/kit';

export const CAT_ICON: Record<string, IconName> = {
  Biyo: 'water', Caafimaad: 'heart', Cunto: 'inbox', Abaar: 'inbox', Hoy: 'home', Waxbarasho: 'report',
  'Agoon iyo Carmal': 'people', Aas: 'flag', Nabad: 'shield', 'Mag / Diya': 'shield', Khilaaf: 'shield', Kale: 'hand',
};
export const catIcon = (c?: string | null) => CAT_ICON[c || ''] || 'hand';

export const coverFor = (c: Pick<Campaign, 'cover_url' | 'category'>) =>
  publicFile(c.cover_url) ? { uri: publicFile(c.cover_url)! } : null;

export function Cover({ c, iconSize = 44 }: { c: Pick<Campaign, 'cover_url' | 'category'>; iconSize?: number }) {
  const [failed, setFailed] = useState(false);
  const src = coverFor(c);
  if (!src || failed) {
    const cc = catColor(c.category);
    return (
      <View style={{ flex: 1, width: '100%', height: '100%', backgroundColor: cc.c, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', width: '70%', aspectRatio: 1, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.10)', right: '-18%', top: '-30%' }} />
        <Icon name={catIcon(c.category)} size={iconSize} color="#FFFFFF" width={2} />
      </View>
    );
  }
  return <Image source={src} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} onError={() => setFailed(true)} />;
}

/** Photo credit under an image. */
export function Caption({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={{ fontFamily: Fonts.serifItalic, fontSize: 12.5, lineHeight: 17, color: t.muted, marginTop: 6 }}>{children}</Text>;
}

const open = (c: Campaign) => router.push({ pathname: '/olole/[slug]', params: { slug: c.slug } });

function CatLabel({ c }: { c: Campaign }) {
  const cc = catColor(c.category);
  const closed = c.status !== 'furan';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill, backgroundColor: closed ? '#FFFFFF' : cc.c }}>
      <Icon name={catIcon(c.category)} size={13} color={closed ? '#34463D' : '#FFFFFF'} width={2.4} />
      <Text style={{ fontFamily: Fonts.heavy, fontSize: 12.5, color: closed ? '#34463D' : '#FFFFFF' }}>{closed ? 'La xiray' : c.category}</Text>
    </View>
  );
}

function Figures({ c, big }: { c: Campaign; big?: boolean }) {
  const t = useTheme();
  const goal = Number(c.goal_amount || 0);
  const raised = Number(c.total_raised || 0);
  const pct = goal ? Math.min(100, (raised / goal) * 100) : 0;
  return (
    <View style={{ gap: 8 }}>
      {goal ? <Progress pct={pct} height={big ? 14 : 12} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontFamily: Fonts.black, fontSize: big ? 20 : 17, color: t.ink, fontVariant: ['tabular-nums'] }}>
          {moneyShort(raised, c.currency)}
          <Text style={{ fontFamily: Fonts.bold, fontSize: 13.5, color: t.muted }}>{goal ? `  ee ${moneyShort(goal, c.currency)}` : '  la helay'}</Text>
        </Text>
        <Text style={{ fontFamily: Fonts.heavy, fontSize: 13.5, color: goal && pct >= 100 ? t.pri2 : t.muted }}>
          {goal ? `${Math.round(pct)}%` : `${c.contributor_count} tabaruc`}
        </Text>
      </View>
    </View>
  );
}

/**
 * lead — a big photo card (home's top campaign, the list).
 * wide — a fixed-width card for horizontal carousels.
 */
export function CampaignCard({ c, wide }: { c: Campaign; wide?: boolean; lead?: boolean; first?: boolean }) {
  const t = useTheme();
  return (
    <Tactile onPress={() => open(c)} color={t.surface} edge={t.line} border={t.line} radius={Radius.xl} label={c.title} style={wide ? { width: 292 } : undefined}>
      <View style={{ height: wide ? 150 : 190, backgroundColor: t.surface2 }}>
        <Cover c={c} />
        <View style={{ position: 'absolute', top: 12, left: 12 }}><CatLabel c={c} /></View>
        {c.status === 'furan' && c.days_left != null ? (
          <View style={{ position: 'absolute', top: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: Radius.pill, backgroundColor: '#FFFFFF' }}>
            <Icon name="clock" size={13} color={t.ink2} width={2.2} />
            <Text style={{ fontFamily: Fonts.heavy, fontSize: 12.5, color: t.ink2 }}>{c.days_left} maalmood</Text>
          </View>
        ) : null}
      </View>
      <View style={{ padding: Space.lg, gap: 10 }}>
        <View style={{ gap: 3 }}>
          <Txt v="h3" numberOfLines={2} style={{ fontSize: 18, lineHeight: 23 }}>{c.title}</Txt>
          {c.location ? <Txt v="small" numberOfLines={1}>{c.location}</Txt> : null}
        </View>
        <Figures c={c} big={!wide} />
      </View>
    </Tactile>
  );
}

export const dedLine = (g: Pick<Gift, 'dedication_kind' | 'dedication_name'>) =>
  g.dedication_name ? `${g.dedication_kind === 'xus' ? 'xuska' : 'sharafta'} ${g.dedication_name}` : null;

export function GiftRow({ g, sub, first }: { g: Gift; sub?: string; first?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: first ? 0 : 1, borderTopColor: t.line }}>
      <Avatar name={g.display_name} anon={g.is_anonymous} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: Fonts.bold, fontSize: 15.5, color: t.ink }}>{g.display_name}</Text>
        <Text numberOfLines={1} style={{ fontSize: 13, color: t.muted }}>{[sub, dedLine(g), ago(g.created_at)].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text style={{ fontFamily: Fonts.black, fontSize: 16, color: t.pri2, fontVariant: ['tabular-nums'] }}>{money(g.amount, g.currency)}</Text>
    </View>
  );
}

/** A figure that counts up from zero once, quickly. */
export function CountUp({ value, currency = 'USD', style }: { value: number; currency?: string; style?: object }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = Date.now();
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / 800);
      setV(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // If frames are paused (background tab, low-power mode), still land on the true figure.
    const done = setTimeout(() => setV(value), 1000);
    return () => { cancelAnimationFrame(raf); clearTimeout(done); };
  }, [value]);
  return <Text style={style}>{moneyShort(v, currency)}</Text>;
}

export function LiveDot() {
  const t = useTheme();
  return <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: t.priBright, borderWidth: 2, borderColor: t.priSoft }} />;
}

export function StatusTag({ c }: { c: Campaign }) {
  return c.status === 'furan' ? <Tag text="Furan" tone="ok" /> : <Tag text="La xiray" tone="mute" />;
}
