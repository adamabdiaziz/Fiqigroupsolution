/**
 * Bulshada — the community feed: progress news with photos, campaigns
 * reaching milestones, new campaigns, and words of support from people.
 * Anyone can add words of support; staff approve them before they appear.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Fonts, Radius, Space } from '@/constants/theme';
import { type Campaign, getCampaigns, getUpdates, publicFile, type Support, useLoad } from '@/lib/api';
import { ago, moneyShort } from '@/lib/format';
import { friendly, supabase } from '@/lib/supabase';
import { Button, Card, Check, Empty, Field, hair, Notice, Screen, Segmented, Skeleton, tap, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

type Item =
  | { kind: 'update'; at: string; id: string; title: string; body: string | null; photos: string[]; slug: string; campaign: string; done: boolean; by: string | null; ok: string | null }
  | { kind: 'word'; at: string; id: string; name: string; message: string; slug: string; campaign: string }
  | { kind: 'milestone'; at: string; id: string; pct: number; slug: string; campaign: string; raised: string }
  | { kind: 'new'; at: string; id: string; slug: string; campaign: string; summary: string | null; category: string };

export default function Community() {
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
      <View style={{ gap: 8, paddingTop: 8 }}>
        <Txt v="display">Bulshada</Txt>
        <Txt>Horumarka mashaariicda, guulaha la gaaray, iyo erayada taageerada ee dadka.</Txt>
      </View>

      <View style={{ gap: 12 }}>
        <Button title={composer ? 'Xir' : 'Qor erayo taageero'} kind="secondary" full={false} small onPress={() => setComposer((v) => !v)} />
        {composer && data ? <Composer camps={data.camps.filter((c) => c.status === 'furan')} onDone={() => setComposer(false)} /> : null}
      </View>

      <Segmented options={[['all', 'Dhammaan'], ['news', 'Warka'], ['words', 'Erayada']]} value={f} onChange={setF} />

      {loading ? <View style={{ gap: 18 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={110} />)}</View> : items.length ? (
        <Animated.View key={f} entering={FadeIn.duration(220)} style={{ marginTop: -8 }}>
          {items.slice(0, 60).map((x, i) => <FeedItem key={x.id} x={x} first={i === 0} />)}
        </Animated.View>
      ) : (
        <Empty icon="people" title="Bulshadu way bilaabanaysaa" text="Marka olole la furo, war la daabaco ama qof erayo taageero qoro, halkan ayay ka muuqanayaan. Noqo qofka ugu horreeya." />
      )}
    </Screen>
  );
}

function FeedItem({ x, first }: { x: Item; first?: boolean }) {
  const t = useTheme();
  const open = () => { tap(); router.push({ pathname: '/olole/[slug]', params: { slug: x.slug } }); };
  const kicker = (label: string, tone?: string) => (
    <Text numberOfLines={1} style={{ fontSize: 12, color: tone || t.muted }}>
      <Text style={{ fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' }}>{label}</Text>{`  ${x.campaign} · ${ago(x.at)}`}
    </Text>
  );
  const wrap = (children: React.ReactNode) => (
    <Pressable onPress={open} accessibilityRole="button"
      style={({ pressed }) => ({ paddingVertical: Space.lg, gap: 8, borderTopWidth: first ? 0 : hair, borderTopColor: t.line2, opacity: pressed ? 0.75 : 1 })}>
      {children}
    </Pressable>
  );
  if (x.kind === 'update') {
    return wrap(<>
      {kicker(x.done ? 'La dhammeeyay' : 'War', x.done ? t.ok : undefined)}
      <Text style={{ fontFamily: Fonts.serifMed, fontSize: 21, lineHeight: 26, color: t.ink, letterSpacing: -0.2 }}>{x.title}</Text>
      {x.photos[0] ? (
        <View style={{ aspectRatio: 3 / 2, borderRadius: 4, overflow: 'hidden', backgroundColor: t.surface3, marginTop: 4 }}>
          <Image source={{ uri: publicFile(x.photos[0])! }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} />
        </View>
      ) : null}
      {x.body ? <Txt numberOfLines={4}>{x.body}</Txt> : null}
      {x.ok ? <Text style={{ fontSize: 13, color: t.ok }}>Waxaa xaqiijiyay {x.ok}</Text> : null}
    </>);
  }
  if (x.kind === 'word') {
    return wrap(<>
      {kicker('Erayo')}
      <View style={{ borderLeftWidth: 2, borderLeftColor: t.line2, paddingLeft: 14, gap: 6, marginTop: 2 }}>
        <Txt v="quote">“{x.message}”</Txt>
        <Txt v="small">{x.name}</Txt>
      </View>
    </>);
  }
  if (x.kind === 'milestone') {
    return wrap(<>
      {kicker('Guul', t.pri)}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
        <Text style={{ fontFamily: Fonts.serifMed, fontSize: 34, color: t.ink, letterSpacing: -0.8, fontVariant: ['tabular-nums', 'lining-nums'] }}>{x.pct}%</Text>
        <Text style={{ flex: 1, fontSize: 15.5, lineHeight: 21, color: t.ink2 }}>{x.pct >= 100 ? 'Yoolka waa la gaaray' : 'yoolka ayaa la gaaray'} — {x.raised} la ururiyay.</Text>
      </View>
    </>);
  }
  return wrap(<>
    {kicker('Olole cusub')}
    <Text style={{ fontFamily: Fonts.serifMed, fontSize: 21, lineHeight: 26, color: t.ink, letterSpacing: -0.2 }}>{x.campaign}</Text>
    {x.summary ? <Txt v="small" numberOfLines={2}>{x.summary}</Txt> : null}
  </>);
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
