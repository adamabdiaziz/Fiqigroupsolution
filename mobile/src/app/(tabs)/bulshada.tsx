/**
 * Bulshada — the community feed: progress news with photos, campaigns
 * reaching milestones, new campaigns, and words of support from people.
 * Anyone can add words of support; staff approve them before they appear.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Radius, Space } from '@/constants/theme';
import { type Campaign, getCampaigns, getUpdates, publicFile, type Support, useLoad } from '@/lib/api';
import { ago, moneyShort, soDate } from '@/lib/format';
import { friendly, supabase } from '@/lib/supabase';
import { Icon, type IconName } from '@/ui/icon';
import { Avatar, Button, Card, Check, Empty, Field, Notice, Screen, Segmented, Skeleton, tap, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

type Item =
  | { kind: 'update'; at: string; id: string; title: string; body: string | null; photos: string[]; slug: string; campaign: string; done: boolean; by: string | null; ok: string | null }
  | { kind: 'word'; at: string; id: string; name: string; message: string; slug: string; campaign: string }
  | { kind: 'milestone'; at: string; id: string; pct: number; slug: string; campaign: string; raised: string }
  | { kind: 'new'; at: string; id: string; slug: string; campaign: string; summary: string | null; category: string };

export default function Community() {
  const t = useTheme();
  const [f, setF] = useState<'all' | 'news' | 'words'>('all');
  const [composer, setComposer] = useState(false);
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const [updates, camps, words] = await Promise.all([
      getUpdates(30), getCampaigns(),
      supabase.from('support_public').select('*').order('created_at', { ascending: false }).limit(40),
    ]);
    return { updates, camps, words: (words.data || []) as (Support & { campaign_slug: string })[] };
  });

  const items = useMemo<Item[]>(() => {
    if (!data) return [];
    const title = Object.fromEntries(data.camps.map((c) => [c.campaign_id, c]));
    const out: Item[] = [];
    for (const u of data.updates) out.push({ kind: 'update', at: u.created_at, id: `u${u.id}`, title: u.title, body: u.body, photos: u.photos || [], slug: u.campaign_slug, campaign: u.campaign_title, done: u.kind === 'dhammays', by: u.author_name, ok: u.confirmed_by_name });
    for (const w of data.words) out.push({ kind: 'word', at: w.created_at, id: `w${w.id}`, name: w.name, message: w.message, slug: w.campaign_slug, campaign: title[w.campaign_id]?.title || '' });
    for (const c of data.camps as Campaign[]) {
      out.push({ kind: 'new', at: c.created_at, id: `n${c.campaign_id}`, slug: c.slug, campaign: c.title, summary: c.summary, category: c.category });
      const pct = Number(c.percent_funded || 0);
      const hit = [100, 75, 50, 25].find((m) => pct >= m);
      if (hit && c.last_gift_at) out.push({ kind: 'milestone', at: c.last_gift_at, id: `m${c.campaign_id}`, pct: hit, slug: c.slug, campaign: c.title, raised: moneyShort(c.total_raised, c.currency) });
    }
    return out.filter((x) => f === 'all' || (f === 'news' ? x.kind !== 'word' : x.kind === 'word')).sort((a, b) => b.at.localeCompare(a.at));
  }, [data, f]);

  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 6 }}>
        <Txt v="eyebrow">Bulshada</Txt>
        <Txt v="display">Waxa ka socda bulshada</Txt>
        <Txt>Horumarka mashaariicda, guulaha la gaaray, iyo erayada taageerada ee dadka.</Txt>
      </View>

      <Pressable onPress={() => { tap(); setComposer((v) => !v); }} accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: Radius.lg, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface }}>
        <Avatar name="?" anon />
        <Text style={{ flex: 1, color: t.muted, fontSize: 15 }}>Qor erayo taageero…</Text>
        <Icon name={composer ? 'close' : 'edit'} size={18} color={t.pri} />
      </Pressable>
      {composer && data ? <Composer camps={data.camps.filter((c) => c.status === 'furan')} onDone={() => setComposer(false)} /> : null}

      <Segmented options={[['all', 'Dhammaan'], ['news', 'Warka'], ['words', 'Erayada']]} value={f} onChange={setF} />

      {loading ? [0, 1, 2].map((i) => <Skeleton key={i} h={140} r={20} />) : items.length ? items.slice(0, 60).map((x, i) => (
        <Animated.View key={x.id} entering={FadeInDown.delay(Math.min(i, 6) * 50).duration(380)}>
          <FeedItem x={x} />
        </Animated.View>
      )) : (
        <Card><Empty icon="people" title="Bulshadu way bilaabanaysaa" text="Marka olole la furo, war la daabaco ama qof erayo taageero qoro, halkan ayay ka muuqanayaan. Noqo qofka ugu horreeya." /></Card>
      )}
    </Screen>
  );
}

function FeedItem({ x }: { x: Item }) {
  const t = useTheme();
  const open = () => router.push({ pathname: '/olole/[slug]', params: { slug: x.slug } });
  const head = (icon: IconName, label: string, tone: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
      <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: t.priSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={16} color={tone} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '800', color: t.ink }}>{label}</Text>
        <Text numberOfLines={1} style={{ fontSize: 12, color: t.muted }}>{x.campaign} · {ago(x.at)}</Text>
      </View>
    </View>
  );
  if (x.kind === 'update') {
    return (
      <Card onPress={open} pad={0} style={{ overflow: 'hidden' }}>
        {x.photos[0] ? <Image source={{ uri: publicFile(x.photos[0])! }} style={{ width: '100%', aspectRatio: 16 / 10 }} contentFit="cover" transition={250} /> : null}
        <View style={{ padding: Space.lg }}>
          {head(x.done ? 'checkCircle' : 'report', x.done ? 'Shaqo la dhammeeyay' : 'War cusub', x.done ? t.ok : t.pri)}
          <Txt v="h3">{x.title}</Txt>
          {x.body ? <Txt numberOfLines={4} style={{ marginTop: 6, fontSize: 14.5 }}>{x.body}</Txt> : null}
          {x.ok ? <Text style={{ marginTop: 10, fontSize: 12.5, color: t.ok, fontWeight: '700' }}>Waxaa xaqiijiyay {x.ok}</Text> : null}
        </View>
      </Card>
    );
  }
  if (x.kind === 'word') {
    return (
      <Card onPress={open}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Avatar name={x.name} anon={x.name === 'Qof qarsoodi ah'} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: t.ink, fontSize: 14.5 }}>{x.name}</Text>
            <Text style={{ fontSize: 12, color: t.muted }}>{x.campaign} · {ago(x.at)}</Text>
            <Text style={{ marginTop: 8, fontSize: 15, lineHeight: 22, color: t.ink2, fontStyle: 'italic' }}>“{x.message}”</Text>
          </View>
        </View>
      </Card>
    );
  }
  if (x.kind === 'milestone') {
    return (
      <Card onPress={open} style={{ backgroundColor: t.priDeep, borderColor: t.priDeep }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: '#E8C987', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#E8C987', fontWeight: '800', fontSize: 16 }}>{x.pct}%</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '700' }}>Guul · {soDate(x.at)}</Text>
            <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 19, marginTop: 2 }}>{x.pct >= 100 ? 'Yoolka waa la gaaray' : `${x.pct}% yoolka ayaa la gaaray`}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13 }}>{x.campaign} · {x.raised}</Text>
          </View>
        </View>
      </Card>
    );
  }
  return (
    <Card onPress={open}>
      {head('flag', 'Olole cusub', t.gold)}
      <Txt v="h3">{x.campaign}</Txt>
      {x.summary ? <Txt v="small" numberOfLines={2} style={{ marginTop: 4 }}>{x.summary}</Txt> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
        <Text style={{ color: t.pri, fontWeight: '800', fontSize: 13.5 }}>Eeg ololaha</Text>
        <Icon name="chevron" size={14} color={t.pri} width={2} />
      </View>
    </Card>
  );
}

function Composer({ camps, onDone }: { camps: Campaign[]; onDone: () => void }) {
  const t = useTheme();
  const toast = useToast();
  const [slug, setSlug] = useState(camps[0]?.slug || '');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!camps.length) return <Notice text="Weli olole furan ma jiro oo erayo loo qoro." />;
  const send = async () => {
    if (name.trim().length < 2 && !anon) return setErr('Geli magacaaga ama dooro qarsoodi.');
    if (msg.trim().length < 2) return setErr('Qor erayadaada.');
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc('submit_support', { p_campaign_slug: slug, p_fundraiser_slug: null, p_name: anon ? 'Qof qarsoodi ah' : name.trim(), p_message: msg.trim(), p_anonymous: anon });
    setBusy(false);
    if (error) return setErr(friendly(error));
    toast('Mahadsanid — erayadaada way muuqan doonaan marka la ansixiyo');
    onDone();
  };
  return (
    <Card style={{ gap: 12 }}>
      <Txt v="label">Ololaha</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {camps.slice(0, 8).map((c) => (
          <Pressable key={c.slug} onPress={() => { tap(); setSlug(c.slug); }}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1, borderColor: slug === c.slug ? t.pri : t.line2, backgroundColor: slug === c.slug ? t.priSoft : t.surface }}>
            <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: slug === c.slug ? t.pri : t.ink2, maxWidth: 220 }}>{c.title}</Text>
          </Pressable>
        ))}
      </View>
      {!anon ? <Field label="Magacaaga" value={name} onChangeText={setName} /> : null}
      <Field label="Erayadaada" multiline value={msg} onChangeText={setMsg} maxLength={500} placeholder="Alle ha idinka abaal mariyo…" hint={`${msg.length} / 500 · waxaa ansixinaya shaqaalaha ka hor intaan la muujin`} />
      <Check label="Ha muujin magacayga" value={anon} onChange={setAnon} />
      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title="Dir" icon="send" loading={busy} onPress={send} />
    </Card>
  );
}
