/** Ololeyaasha — every published campaign, open first, with search and filters, as a ledger list. */
import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { CampaignCard } from '@/components/campaign';
import { Radius } from '@/constants/theme';
import { getCampaigns, useLoad } from '@/lib/api';
import { mineFirst, useCountry } from '@/lib/country';
import { tr } from '@/lib/i18n';
import { Icon, type IconName } from '@/ui/icon';
import { Empty, hair, Notice, Screen, Skeleton, tap, useTheme } from '@/ui/kit';

type Filter = 'furan' | 'dhow' | 'xiran' | 'all';
const STATUS = (): [Filter, string][] => [['furan', tr('Furan', 'Open')], ['dhow', tr('Dhow yoolka', 'Near goal')], ['xiran', tr('La xiray', 'Closed')], ['all', tr('Dhammaan', 'All')]];
const CATS: [string, IconName][] = [['Biyo', 'water'], ['Caafimaad', 'heart'], ['Cunto', 'inbox'], ['Hoy', 'home'], ['Waxbarasho', 'report'], ['Nabad', 'shield']];

export default function Campaigns() {
  const t = useTheme();
  const { qayb } = useLocalSearchParams<{ qayb?: string }>();
  const { data, loading, refreshing, refresh, error } = useLoad(getCampaigns, [], 'ololeyaasha');
  const { code } = useCountry();
  const [f, setF] = useState<Filter>('furan');
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const all = data || [];
    const s = q.trim().toLowerCase();
    // The person's country first (then campaigns for everyone), the chosen order within each.
    return mineFirst(all
      .filter((c) => f === 'all' || (f === 'xiran' ? c.status !== 'furan' : c.status === 'furan'))
      .filter((c) => f !== 'dhow' || (c.goal_amount && Number(c.total_raised) / Number(c.goal_amount) >= 0.6 && Number(c.total_raised) < Number(c.goal_amount)))
      .filter((c) => !qayb || c.category === qayb || (qayb === 'Nabad' && ['Nabad', 'Khilaaf', 'Mag / Diya'].includes(c.category)))
      .filter((c) => !s || [c.title, c.category, c.location, c.summary].some((x) => String(x || '').toLowerCase().includes(s)))
      .sort((a, b) => f === 'dhow' ? Number(b.percent_funded) - Number(a.percent_funded) : (a.status === 'furan' ? 0 : 1) - (b.status === 'furan' ? 0 : 1)), code);
  }, [data, f, q, qayb, code]);

  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface2, borderRadius: Radius.pill, paddingHorizontal: 15, height: 44 }}>
          <Icon name="search" size={19} color={t.muted} width={1.9} />
          <TextInput value={q} onChangeText={setQ} placeholder={tr('Raadi olole, goob, nooc', 'Search campaigns, places, types')} placeholderTextColor={t.muted}
            style={{ flex: 1, fontSize: 16, color: t.ink }} returnKeyType="search" accessibilityLabel={tr('Raadi', 'Search')} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center', paddingRight: 20 }} style={{ marginRight: -20 }}>
          {STATUS().map(([v, l]) => <FilterChip key={v} label={l} on={f === v} onPress={() => setF(v)} role="tab" />)}
          <View style={{ width: hair * 2, height: 22, backgroundColor: t.line2, marginHorizontal: 4 }} />
          {CATS.map(([name, icon]) => (
            <FilterChip key={name} label={name} icon={icon} on={qayb === name} onPress={() => router.setParams({ qayb: qayb === name ? '' : name })} />
          ))}
        </ScrollView>
      </View>

      {error ? <Notice tone="warn" text={error} /> : null}
      {loading ? <View style={{ gap: 16 }}>{[0, 1].map((i) => <Skeleton key={i} h={300} r={Radius.xl} />)}</View> : list.length ? (
        <Animated.View key={f + (qayb || '')} entering={FadeInDown.duration(260)} style={{ gap: 16 }}>
          {list.map((c) => <CampaignCard key={c.campaign_id} c={c} />)}
        </Animated.View>
      ) : (
        <Empty icon="search" title={q ? tr('Waxba lama helin', 'Nothing found') : tr('Halkan weli olole ma jiro', 'No campaigns here yet')} text={q ? tr('Isku day eray kale.', 'Try another word.') : tr('Marka olole la furo, halkan ayuu ka muuqanayaa.', 'When a campaign opens, it will appear here.')} />
      )}
    </Screen>
  );
}

function FilterChip({ label, on, onPress, icon, role = 'checkbox' }: { label: string; on: boolean; onPress: () => void; icon?: IconName; role?: 'tab' | 'checkbox' }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole={role} accessibilityState={role === 'tab' ? { selected: on } : { checked: on }} accessibilityLabel={label}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, height: 36, paddingHorizontal: icon ? 13 : 15, borderRadius: Radius.pill,
        backgroundColor: on ? t.ink : t.surface2, opacity: pressed ? 0.75 : 1 })}>
      {icon ? <Icon name={on ? 'check' : icon} size={15} color={on ? '#FFFFFF' : t.ink2} width={1.9} /> : null}
      <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: on ? '600' : '500', color: on ? '#FFFFFF' : t.ink2 }}>{label}</Text>
    </Pressable>
  );
}
