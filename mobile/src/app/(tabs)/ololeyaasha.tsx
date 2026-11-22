/** Ololeyaasha — every published campaign, open first, with search and filters, as a ledger list. */
import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { CampaignCard } from '@/components/campaign';
import { Radius } from '@/constants/theme';
import { getCampaigns, useLoad } from '@/lib/api';
import { moneyShort } from '@/lib/format';
import { Icon } from '@/ui/icon';
import { Empty, Notice, Screen, Segmented, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

type Filter = 'furan' | 'dhow' | 'xiran' | 'all';

export default function Campaigns() {
  const t = useTheme();
  const { qayb } = useLocalSearchParams<{ qayb?: string }>();
  const { data, loading, refreshing, refresh, error } = useLoad(getCampaigns);
  const [f, setF] = useState<Filter>('furan');
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const all = data || [];
    const s = q.trim().toLowerCase();
    return all
      .filter((c) => f === 'all' || (f === 'xiran' ? c.status !== 'furan' : c.status === 'furan'))
      .filter((c) => f !== 'dhow' || (c.goal_amount && Number(c.total_raised) / Number(c.goal_amount) >= 0.6 && Number(c.total_raised) < Number(c.goal_amount)))
      .filter((c) => !qayb || c.category === qayb || (qayb === 'Nabad' && ['Nabad', 'Khilaaf', 'Mag / Diya'].includes(c.category)))
      .filter((c) => !s || [c.title, c.category, c.location, c.summary].some((x) => String(x || '').toLowerCase().includes(s)))
      .sort((a, b) => f === 'dhow' ? Number(b.percent_funded) - Number(a.percent_funded) : (a.status === 'furan' ? 0 : 1) - (b.status === 'furan' ? 0 : 1));
  }, [data, f, q, qayb]);
  const raised = (data || []).reduce((s, c) => s + Number(c.total_raised || 0), 0);

  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 8, paddingTop: 8 }}>
        <Txt v="display">Ololeyaasha</Txt>
        <Txt v="body">{data ? `${data.length} olole · ${moneyShort(raised)} la ururiyay. Lacag kasta iyo kharash kasta waa muuqdaan.` : 'Lacag kasta iyo kharash kasta waa muuqdaan.'}</Txt>
      </View>

      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface2, borderRadius: Radius.md, paddingHorizontal: 12, minHeight: 44 }}>
          <Icon name="search" size={17} color={t.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Raadi olole, goob, nooc" placeholderTextColor={t.muted}
            style={{ flex: 1, fontSize: 16, color: t.ink }} returnKeyType="search" accessibilityLabel="Raadi" />
        </View>
        {qayb ? (
          <Pressable onPress={() => { tap(); router.setParams({ qayb: '' }); }} accessibilityRole="button" accessibilityLabel={`Ka saar ${qayb}`} hitSlop={8}
            style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
            <Text style={{ color: t.ink, fontWeight: '500', fontSize: 14.5 }}>Qaybta: {qayb}</Text>
            <Icon name="close" size={14} color={t.muted} width={2} />
          </Pressable>
        ) : null}
      </View>
      <Segmented<Filter> options={[['furan', 'Furan'], ['dhow', 'Dhow yoolka'], ['xiran', 'La xiray'], ['all', 'Dhammaan']]} value={f} onChange={setF} />

      {error ? <Notice tone="warn" text={error} /> : null}
      {loading ? <View style={{ gap: 18 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={92} />)}</View> : list.length ? (
        <Animated.View key={f + (qayb || '')} entering={FadeIn.duration(220)} style={{ marginTop: -8 }}>
          {list.map((c, i) => <CampaignCard key={c.campaign_id} c={c} first={i === 0} />)}
        </Animated.View>
      ) : (
        <Empty icon="search" title={q ? 'Waxba lama helin' : 'Halkan weli olole ma jiro'} text={q ? 'Isku day eray kale.' : 'Marka olole la furo, halkan ayuu ka muuqanayaa.'} />
      )}
    </Screen>
  );
}
