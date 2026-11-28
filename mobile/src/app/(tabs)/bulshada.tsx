/**
 * Bulshada — the whole community feed (the same posts as Hoyga, all of them):
 * news with photos and clips, new projects, milestones, this week's givers,
 * events and words of support. Anyone can add words of support; staff
 * approve them before they appear.
 */
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { buildFeed, Feed } from '@/components/feed';
import { Radius } from '@/constants/theme';
import { type Campaign, getCampaigns, getEvents, getRecentGifts, getSupportWords, getUpdates, useLoad } from '@/lib/api';
import { useCountry } from '@/lib/country';
import { useCounts } from '@/lib/reactions';
import { friendly, supabase } from '@/lib/supabase';
import { tr } from '@/lib/i18n';
import { Icon } from '@/ui/icon';
import { Button, Card, Check, Empty, Field, Notice, Screen, Segmented, Skeleton, tap, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

export default function Community() {
  const t = useTheme();
  const [f, setF] = useState<'all' | 'media' | 'words'>('all');
  const { code } = useCountry();
  const [composer, setComposer] = useState(false);
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const soft = <T,>(p: Promise<T>, empty: T) => p.catch(() => empty);
    const [updates, camps, gifts, events, words] = await Promise.all([
      getUpdates(60), getCampaigns(), soft(getRecentGifts(60), []), soft(getEvents(), []), soft(getSupportWords(40), []),
    ]);
    return { updates, camps, gifts, events, words };
  }, [], 'bulshada-feed');

  const posts = useMemo(() => {
    if (!data) return [];
    const all = buildFeed(data, code);
    if (f === 'media') return all.filter((p) => p.kind === 'update' && ((p.u.photos?.length || 0) + (p.u.videos?.length || 0)) > 0);
    if (f === 'words') return all.filter((p) => p.kind === 'word');
    return all;
  }, [data, f, code]);
  const counts = useCounts((data?.updates || []).map((u) => u.id));

  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}><Segmented options={[['all', tr('Dhammaan', 'All')], ['media', tr('Sawirro', 'Photos')], ['words', tr('Erayada', 'Words')]]} value={f} onChange={setF} /></View>
          <Pressable onPress={() => { tap(); setComposer((v) => !v); }} accessibilityRole="button" accessibilityLabel={composer ? tr('Xir', 'Close') : tr('Qor erayo taageero', 'Write words of support')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 13, borderRadius: Radius.pill, backgroundColor: composer ? t.surface2 : t.ink }}>
            <Icon name={composer ? 'close' : 'edit'} size={15} color={composer ? t.ink : '#FFFFFF'} width={2} />
            <Text style={{ fontSize: 14, fontWeight: '600', color: composer ? t.ink : '#FFFFFF' }}>{composer ? tr('Xir', 'Close') : tr('Qor', 'Write')}</Text>
          </Pressable>
        </View>
        {composer && data ? <Composer camps={data.camps.filter((c) => c.status === 'furan')} onDone={() => setComposer(false)} /> : null}
      </View>

      {loading ? <View style={{ gap: 14 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={260} r={Radius.lg} />)}</View> : posts.length ? (
        <Feed key={f} posts={posts.slice(0, 80)} counts={counts} />
      ) : (
        <Card><Empty icon="people" title={tr('Bulshadu way bilaabanaysaa', 'The community is just getting started')} text={tr('Marka olole la furo, war la daabaco ama qof erayo taageero qoro, halkan ayay ka muuqanayaan. Noqo qofka ugu horreeya.', 'When a project opens, news is posted or someone writes words of support, it appears here. Be the first.')} /></Card>
      )}
    </Screen>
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
