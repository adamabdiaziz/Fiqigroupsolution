/**
 * Bulshada — the community feed: progress news with photos, campaigns
 * reaching milestones, new campaigns, and words of support from people.
 * Anyone can add words of support; staff approve them before they appear.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { type Campaign, getCampaigns, getUpdates, publicFile, type Support, useLoad } from '@/lib/api';
import { ago, moneyShort } from '@/lib/format';
import { Reactions } from '@/components/reactions';
import { mineFirst, useCountry } from '@/lib/country';
import { type Counts, useCounts } from '@/lib/reactions';
import { friendly, supabase } from '@/lib/supabase';
import { tr } from '@/lib/i18n';
import { Icon } from '@/ui/icon';
import { Avatar, Button, Card, Check, Empty, Field, hair, Notice, Screen, Segmented, Skeleton, Tactile, tap, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

type Item = { country?: string | null } & (
  | { kind: 'update'; at: string; id: string; title: string; body: string | null; photos: string[]; slug: string; campaign: string; done: boolean; by: string | null; ok: string | null }
  | { kind: 'word'; at: string; id: string; name: string; message: string; slug: string; campaign: string }
  | { kind: 'milestone'; at: string; id: string; pct: number; slug: string; campaign: string; raised: string }
  | { kind: 'new'; at: string; id: string; slug: string; campaign: string; summary: string | null; category: string });

export default function Community() {
  const t = useTheme();
  const [f, setF] = useState<'all' | 'news' | 'words'>('all');
  const { code } = useCountry();
  const [composer, setComposer] = useState(false);
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const [updates, camps, words] = await Promise.all([
      getUpdates(30), getCampaigns(),
      supabase.from('support_public').select('*').order('created_at', { ascending: false }).limit(40),
    ]);
    return { updates, camps, words: (words.data || []) as (Support & { campaign_slug: string })[] };
  }, [], 'bulshada');

  const items = useMemo<Item[]>(() => {
    if (!data) return [];
    const title = Object.fromEntries(data.camps.map((c) => [c.campaign_id, c]));
    const out: Item[] = [];
    for (const u of data.updates) out.push({ kind: 'update', at: u.created_at, id: `u${u.id}`, title: u.title, body: u.body, photos: u.photos || [], slug: u.campaign_slug, campaign: u.campaign_title, done: u.kind === 'dhammays', by: u.author_name, ok: u.confirmed_by_name, country: u.country });
    for (const w of data.words) out.push({ kind: 'word', at: w.created_at, id: `w${w.id}`, name: w.name, message: w.message, slug: w.campaign_slug, campaign: title[w.campaign_id]?.title || '', country: title[w.campaign_id]?.country });
    for (const c of data.camps as Campaign[]) {
      out.push({ kind: 'new', at: c.created_at, id: `n${c.campaign_id}`, slug: c.slug, campaign: c.title, summary: c.summary, category: c.category, country: c.country });
      const pct = Number(c.percent_funded || 0);
      const hit = [100, 75, 50, 25].find((m) => pct >= m);
      if (hit && c.last_gift_at) out.push({ kind: 'milestone', at: c.last_gift_at, id: `m${c.campaign_id}`, pct: hit, slug: c.slug, campaign: c.title, raised: moneyShort(c.total_raised, c.currency), country: c.country });
    }
    // Newest first — news from the person's country before the rest.
    return mineFirst(out.filter((x) => f === 'all' || (f === 'news' ? x.kind !== 'word' : x.kind === 'word')).sort((a, b) => b.at.localeCompare(a.at)), code);
  }, [data, f, code]);
  const counts = useCounts((data?.updates || []).map((u) => u.id));

  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}><Segmented options={[['all', tr('Dhammaan', 'All')], ['news', tr('Warka', 'News')], ['words', tr('Erayada', 'Words')]]} value={f} onChange={setF} /></View>
          <Pressable onPress={() => { tap(); setComposer((v) => !v); }} accessibilityRole="button" accessibilityLabel={composer ? 'Xir' : tr('Qor erayo taageero', 'Write words of support')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 13, borderRadius: Radius.pill, backgroundColor: composer ? t.surface2 : t.ink }}>
            <Icon name={composer ? 'close' : 'edit'} size={15} color={composer ? t.ink : '#FFFFFF'} width={2} />
            <Text style={{ fontSize: 14, fontWeight: '600', color: composer ? t.ink : '#FFFFFF' }}>{composer ? tr('Xir', 'Close') : tr('Qor', 'Write')}</Text>
          </Pressable>
        </View>
        {composer && data ? <Composer camps={data.camps.filter((c) => c.status === 'furan')} onDone={() => setComposer(false)} /> : null}
      </View>

      {loading ? <View style={{ gap: 14 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={140} r={Radius.lg} />)}</View> : items.length ? (
        <View key={f} style={{ gap: 14 }}>
          {items.slice(0, 60).map((x, i) => <View key={x.id} style={{ borderTopWidth: i ? hair : 0, borderTopColor: "#DEDEE2", paddingTop: i ? 14 : 0 }}><FeedItem x={x} counts={counts} /></View>)}
        </View>
      ) : (
        <Card><Empty icon="people" title={tr('Bulshadu way bilaabanaysaa', 'The community is just getting started')} text={tr('Marka olole la furo, war la daabaco ama qof erayo taageero qoro, halkan ayay ka muuqanayaan. Noqo qofka ugu horreeya.', 'When a campaign opens, news is posted or someone writes words of support, it appears here. Be the first.')} /></Card>
      )}
    </Screen>
  );
}

function FeedItem({ x, counts }: { x: Item; first?: boolean; counts: Record<string, Counts> }) {
  const t = useTheme();
  const open = () => router.push({ pathname: '/olole/[slug]', params: { slug: x.slug } });
  const head = (label: string, bg: string, fg: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
      <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: bg }}>
        <Text style={{ fontWeight: '700', fontSize: 12, color: fg }}>{label}</Text>
      </View>
      <Text numberOfLines={1} style={{ flex: 1, fontSize: 12.5, color: t.muted, fontWeight: '600' }}>{x.campaign} · {ago(x.at)}</Text>
    </View>
  );
  if (x.kind === 'update') {
    return (
      <Card onPress={open} pad={0}>
        {x.photos[0] ? <Image source={{ uri: publicFile(x.photos[0])! }} style={{ width: '100%', aspectRatio: 16 / 10, borderRadius: 14 }} contentFit="cover" transition={200} /> : null}
        <View style={{ paddingTop: 10 }}>
          {head(x.done ? tr('La dhammeeyay', 'Completed') : tr('War cusub', 'News'), x.done ? t.priSoft : t.surface2, x.done ? t.pri2 : t.ink2)}
          <Txt v="h3">{x.title}</Txt>
          {x.body ? <Txt numberOfLines={4} style={{ marginTop: 6, fontSize: 15 }}>{x.body}</Txt> : null}
          {x.ok ? <Text style={{ marginTop: 10, fontSize: 13, color: t.pri2, fontWeight: '700' }}>Waxaa xaqiijiyay {x.ok}</Text> : null}
          <View style={{ marginTop: 12 }}><Reactions id={x.id.slice(1)} counts={counts[x.id.slice(1)]} /></View>
        </View>
      </Card>
    );
  }
  if (x.kind === 'word') {
    return (
      <Card onPress={open}>
        {head('Erayo', t.surface2, t.ink2)}
        <Txt v="quote">“{x.message}”</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
          <Avatar name={x.name} anon={x.name === 'Qof qarsoodi ah'} size={30} />
          <Text style={{ fontWeight: '700', fontSize: 14, color: t.ink2 }}>{x.name}</Text>
        </View>
      </Card>
    );
  }
  if (x.kind === 'milestone') {
    return (
      <Tactile onPress={open} label={x.campaign}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontWeight: '800', fontSize: 19, color: t.pri2 }}>{x.pct}%</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', fontSize: 12.5, color: t.pri2 }}>{tr('Guul', 'Milestone')} · {ago(x.at)}</Text>
            <Text style={{ fontWeight: '800', fontSize: 17, color: t.ink, marginTop: 2 }}>{x.pct >= 100 ? tr('Yoolka waa la gaaray!', 'Goal reached!') : tr(`${x.pct}% yoolka ayaa la gaaray`, `${x.pct}% of the goal reached`)}</Text>
            <Text numberOfLines={1} style={{ fontWeight: '600', fontSize: 13.5, color: t.muted }}>{x.campaign} · {x.raised}</Text>
          </View>
        </View>
      </Tactile>
    );
  }
  return (
    <Card onPress={open}>
      {head(tr('Olole cusub', 'New campaign'), t.priSoft, t.pri2)}
      <Txt v="h3">{x.campaign}</Txt>
      {x.summary ? <Txt v="small" numberOfLines={2} style={{ marginTop: 4 }}>{x.summary}</Txt> : null}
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
  if (!camps.length) return <Notice text={tr('Weli olole furan ma jiro oo erayo loo qoro.', 'There is no open campaign to write to yet.')} />;
  const send = async () => {
    if (name.trim().length < 2 && !anon) return setErr(tr('Geli magacaaga ama dooro qarsoodi.', 'Enter your name or choose anonymous.'));
    if (msg.trim().length < 2) return setErr(tr('Qor erayadaada.', 'Write your words.'));
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc('submit_support', { p_campaign_slug: slug, p_fundraiser_slug: null, p_name: anon ? 'Qof qarsoodi ah' : name.trim(), p_message: msg.trim(), p_anonymous: anon });
    setBusy(false);
    if (error) return setErr(friendly(error));
    toast(tr('Mahadsanid — erayadaada way muuqan doonaan marka la ansixiyo', 'Thank you — your words will appear once approved'));
    onDone();
  };
  return (
    <Card style={{ gap: 12 }}>
      <Txt v="label">{tr('Ololaha', 'Campaign')}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {camps.slice(0, 8).map((c) => (
          <Pressable key={c.slug} onPress={() => { tap(); setSlug(c.slug); }}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1, borderColor: slug === c.slug ? t.pri : t.line2, backgroundColor: slug === c.slug ? t.priSoft : t.surface }}>
            <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: slug === c.slug ? t.pri : t.ink2, maxWidth: 220 }}>{c.title}</Text>
          </Pressable>
        ))}
      </View>
      {!anon ? <Field label={tr('Magacaaga', 'Your name')} value={name} onChangeText={setName} /> : null}
      <Field label={tr('Erayadaada', 'Your words')} multiline value={msg} onChangeText={setMsg} maxLength={500} placeholder={tr('Alle ha idinka abaal mariyo…', 'May God reward you…')} hint={`${msg.length} / 500 · waxaa ansixinaya shaqaalaha ka hor intaan la muujin`} />
      <Check label={tr('Ha muujin magacayga', 'Don’t show my name')} value={anon} onChange={setAnon} />
      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title={tr('Dir', 'Send')} icon="send" loading={busy} onPress={send} />
    </Card>
  );
}
