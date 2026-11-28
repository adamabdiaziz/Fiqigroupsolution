/**
 * Bulshada — the whole community feed (the same posts as Hoyga, all of them):
 * news with photos and clips, new projects, milestones, this week's givers,
 * events, polls, the community's notices (a passing, a wedding, a birth, an
 * achievement) and words of support. "Qor" lets anyone write words of
 * support or share a notice; staff approve both before they appear.
 */
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ShareNotice } from '@/components/community';
import { SupportComposer } from '@/components/support';
import { buildFeed, Feed } from '@/components/feed';
import { Radius } from '@/constants/theme';
import { getCampaigns, getEvents, getNotices, getPolls, getRecentGifts, getSupportWords, getUpdates, useLoad } from '@/lib/api';
import { useCountry } from '@/lib/country';
import { useCounts } from '@/lib/reactions';
import { tr } from '@/lib/i18n';
import { Icon } from '@/ui/icon';
import { Empty, Screen, Segmented, Skeleton, tap, useTheme } from '@/ui/kit';

export default function Community() {
  const t = useTheme();
  const [f, setF] = useState<'all' | 'media' | 'notices' | 'words'>('all');
  const { code } = useCountry();
  const [composer, setComposer] = useState<null | 'menu' | 'words'>(null);
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const soft = <T,>(p: Promise<T>, empty: T) => p.catch(() => empty);
    const [updates, camps, gifts, events, words, polls, notices] = await Promise.all([
      getUpdates(60), getCampaigns(), soft(getRecentGifts(60), []), soft(getEvents(), []), soft(getSupportWords(40), []), soft(getPolls(), []), soft(getNotices(60), []),
    ]);
    return { updates, camps, gifts, events, words, polls, notices };
  }, [], 'bulshada-feed-v2');

  const posts = useMemo(() => {
    if (!data) return [];
    const all = buildFeed(data, code);
    if (f === 'media') return all.filter((p) => p.kind === 'update' && ((p.u.photos?.length || 0) + (p.u.videos?.length || 0)) > 0);
    if (f === 'words') return all.filter((p) => p.kind === 'word');
    if (f === 'notices') return all.filter((p) => p.kind === 'notice' || p.kind === 'poll');
    return all;
  }, [data, f, code]);
  const counts = useCounts((data?.updates || []).map((u) => u.id));

  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}><Segmented options={[['all', tr('Dhammaan', 'All')], ['media', tr('Sawirro', 'Photos')], ['notices', tr('Bulsho', 'Notices')], ['words', tr('Erayo', 'Words')]]} value={f} onChange={setF} /></View>
          <Pressable onPress={() => { tap(); setComposer((v) => (v ? null : 'menu')); }} accessibilityRole="button" accessibilityLabel={composer ? tr('Xir', 'Close') : tr('Qor', 'Write')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 13, borderRadius: Radius.pill, backgroundColor: composer ? t.surface2 : t.ink }}>
            <Icon name={composer ? 'close' : 'edit'} size={15} color={composer ? t.ink : '#FFFFFF'} width={2} />
            <Text style={{ fontSize: 14, fontWeight: '600', color: composer ? t.ink : '#FFFFFF' }}>{composer ? tr('Xir', 'Close') : tr('Qor', 'Write')}</Text>
          </Pressable>
        </View>
        {composer === 'menu' ? (
          <View style={{ gap: 8 }}>
            <ShareNotice />
            <Pressable onPress={() => { tap(); setComposer('words'); }} accessibilityRole="button"
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: Radius.xl, borderWidth: 1, borderColor: t.line2, borderStyle: 'dashed', opacity: pressed ? 0.6 : 1 })}>
              <Icon name="edit" size={18} color={t.ink} width={2} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: t.ink }}>{tr('Qor erayo taageero', 'Write words of support')}</Text>
                <Text style={{ fontSize: 13, color: t.muted }}>{tr('Dhiirrigeli dadka mashruuc ka shaqeeya', 'Encourage the people behind a project')}</Text>
              </View>
            </Pressable>
          </View>
        ) : null}
        {composer === 'words' && data ? <SupportComposer camps={data.camps.filter((c) => c.status === 'furan')} onDone={() => setComposer(null)} /> : null}
      </View>

      {loading ? <View style={{ gap: 14 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={260} r={Radius.lg} />)}</View> : posts.length ? (
        <Feed key={f} posts={posts.slice(0, 80)} counts={counts} />
      ) : (
        <View style={{ gap: 14 }}>
          <Empty icon="people" title={tr('Bulshadu way bilaabanaysaa', 'The community is just getting started')} text={tr('Marka mashruuc la furo, war la daabaco, ama qof ogeysiis ama erayo taageero soo diro, halkan ayay ka muuqanayaan. Noqo qofka ugu horreeya.', 'When a project opens, news is posted, or someone shares a notice or words of support, it appears here. Be the first.')} />
          <ShareNotice />
        </View>
      )}
    </Screen>
  );
}
