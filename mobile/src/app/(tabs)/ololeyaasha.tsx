/** Ololeyaasha — every published campaign, open first, with search and filters, as a ledger list. */
import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { CampaignCard } from '@/components/campaign';
import { Radius } from '@/constants/theme';
import { getCampaigns, useLoad } from '@/lib/api';
import { Icon, type IconName } from '@/ui/icon';
import { Empty, hair, Notice, Screen, Skeleton, tap, useTheme } from '@/ui/kit';

type Filter = 'furan' | 'dhow' | 'xiran' | 'all';
const STATUS: [Filter, string][] = [['furan', 'Furan'], ['dhow', 'Dhow yoolka'], ['xiran', 'La xiray'], ['all', 'Dhammaan']];
const CATS: [string, IconName][] = [['Biyo', 'water'], ['Caafimaad', 'heart'], ['Cunto', 'inbox'], ['Hoy', 'home'], ['Waxbarasho', 'report'], ['Nabad', 'shield']];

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

  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface2, borderRadius: Radius.pill, paddingHorizontal: 15, height: 44 }}>
          <Icon name="search" size={19} color={t.muted} width={1.9} />
          <TextInput value={q} onChangeText={setQ} placeholder="Raadi olole, goob, nooc" placeholderTextColor={t.muted}
            style={{ flex: 1, fontSize: 16, color: t.ink }} returnKeyType="search" accessibilityLabel="Raadi" />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center', paddingRight: 20 }} style={{ marginRight: -20 }}>
          {STATUS.map(([v, l]) => <FilterChip key={v} label={l} on={f === v} onPress={() => setF(v)} role="tab" />)}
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
        <Empty icon="search" title={q ? 'Waxba lama helin' : 'Halkan weli olole ma jiro'} text={q ? 'Isku day eray kale.' : 'Marka olole la furo, halkan ayuu ka muuqanayaa.'} />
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
