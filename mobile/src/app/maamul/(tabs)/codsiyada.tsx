/** Codsiyada — help requests: urgent first, filters and search; opens the case screen. */
import { useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { CaseRow, Stat, StaffHeader, StaffScroll } from '@/components/staff';
import { Radius } from '@/constants/theme';
import { useDesk } from '@/lib/desk';
import { Icon } from '@/ui/icon';
import { Card, Empty, Segmented, useTheme } from '@/ui/kit';

type F = 'furan' | 'degdeg' | 'xiran' | 'all';

export default function Cases() {
  const t = useTheme();
  const { desk, refreshing, refresh } = useDesk();
  const [f, setF] = useState<F>('furan');
  const [q, setQ] = useState('');
  const all = useMemo(() => desk?.cases || [], [desk]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return all
      .filter((c) => f === 'all' || (f === 'furan' ? ['cusub', 'la eegayaa', 'la ansixiyay'].includes(c.status) : f === 'degdeg' ? c.urgency === 'degdeg' && !['la xiray', 'la diiday'].includes(c.status) : ['la diiday', 'la xiray', 'la caawiyay'].includes(c.status)))
      .filter((c) => !s || [c.full_name, c.subject_name, c.phone, c.village, c.district, c.ref_code, c.category].some((x) => String(x || '').toLowerCase().includes(s)))
      .sort((a, b) => (b.urgency === 'degdeg' ? 1 : 0) - (a.urgency === 'degdeg' ? 1 : 0) || a.created_at.localeCompare(b.created_at));
  }, [all, f, q]);
  const decided = all.filter((c) => c.decided_at);
  const avg = decided.length ? decided.reduce((s, c) => s + (Date.parse(c.decided_at!) - Date.parse(c.created_at)) / 864e5, 0) / decided.length : null;

  return (
    <StaffScroll refreshing={refreshing} onRefresh={refresh} header={
      <StaffHeader eyebrow="Adeegga bulshada" title="Codsiyada" sub="Xog qarsoodi ah. Go’aan kasta waxaa la qoraa sababtiisa.">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat dark icon="inbox" n={all.filter((c) => c.status === 'cusub').length} l="Cusub" warn={all.some((c) => c.status === 'cusub')} />
          <Stat dark icon="alert" n={all.filter((c) => c.urgency === 'degdeg' && ['cusub', 'la eegayaa'].includes(c.status)).length} l="Degdeg" />
          <Stat dark icon="clock" n={avg == null ? '—' : `${avg < 1 ? '<1' : avg.toFixed(1)}m`} l="Go’aanka" />
        </View>
      </StaffHeader>
    }>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface, borderWidth: 1, borderColor: t.line2, borderRadius: Radius.md, paddingHorizontal: 14, minHeight: 48 }}>
        <Icon name="search" size={18} color={t.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Magac, tuulo, tixraac…" placeholderTextColor={t.muted} style={{ flex: 1, fontSize: 16, color: t.ink }} accessibilityLabel="Raadi codsi" />
      </View>
      <Segmented<F> options={[['furan', 'Furan'], ['degdeg', 'Degdeg'], ['xiran', 'La dhammeeyay'], ['all', 'Dhammaan']]} value={f} onChange={setF} />
      {list.length ? list.slice(0, 80).map((c, i) => (
        <Animated.View key={c.id} entering={FadeInDown.delay(Math.min(i, 8) * 35)}><CaseRow c={c} /></Animated.View>
      )) : <Card><Empty icon="hand" title="Codsi ma jiro" text="Codsiyada app-ka iyo bogga “Codso caawimaad” halkan ayay ka muuqdaan." /></Card>}
    </StaffScroll>
  );
}
