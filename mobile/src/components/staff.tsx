/**
 * Pieces shared by the staff screens. The workspace uses the same paper and
 * type as the public app — it is the same organisation — and marks itself
 * with a plain "Goobta shaqada" label and a green rule under the header,
 * not a different colour scheme. Lists are rows; counts are figures.
 */
import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts, MaxWidth, Space } from '@/constants/theme';
import { ago, soDate } from '@/lib/format';
import { CASE_STATUS, type Case, needName } from '@/lib/staff';
import { Icon, type IconName } from '@/ui/icon';
import { hair, Tag, tap, Txt, useTheme } from '@/ui/kit';

export function StaffHeader({ eyebrow, title, sub, right, children }: { eyebrow: string; title: string; sub?: string; right?: React.ReactNode; children?: React.ReactNode }) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: ins.top + 12, paddingHorizontal: Space.xl, backgroundColor: t.bg }}>
      <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: 16, paddingBottom: Space.lg, borderBottomWidth: 2, borderBottomColor: t.pri }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1, gap: 6 }}>
            <Txt v="eyebrow" color={t.pri}>{eyebrow}</Txt>
            <Txt v="h1">{title}</Txt>
            {sub ? <Txt v="small">{sub}</Txt> : null}
          </View>
          {right}
        </View>
        {children}
      </View>
    </View>
  );
}

/** A count: serif figure over a label, separated from its neighbours by a hairline. */
export function Stat({ n, l, warn, onPress }: { icon?: IconName; n: string | number; l: string; warn?: boolean; onPress?: () => void; dark?: boolean }) {
  const t = useTheme();
  return (
    <Pressable disabled={!onPress} onPress={() => { tap(); onPress?.(); }} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={`${l}: ${n}`}
      style={({ pressed }) => ({ flex: 1, paddingTop: 10, gap: 2, borderTopWidth: hair, borderTopColor: t.line2, opacity: pressed ? 0.6 : 1 })}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.serifMed, fontSize: 26, lineHeight: 30, color: warn ? t.bad : t.ink, fontVariant: ['tabular-nums', 'lining-nums'] }}>{n}</Text>
      <Text numberOfLines={1} style={{ fontSize: 12.5, color: warn ? t.bad : t.muted }}>{l}</Text>
    </Pressable>
  );
}

export function CaseRow({ c, first }: { c: Case; first?: boolean }) {
  const t = useTheme();
  const [lbl, tone] = CASE_STATUS[c.status] || [c.status, 'mute'];
  const urgent = c.urgency === 'degdeg';
  return (
    <Pressable onPress={() => { tap(); router.push({ pathname: '/portal/codsi/[id]', params: { id: c.id } }); }} accessibilityRole="button"
      style={({ pressed }) => ({ paddingVertical: 14, gap: 4, borderTopWidth: first ? 0 : hair, borderTopColor: t.line2, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Text style={{ fontSize: 12, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase', color: urgent ? t.bad : t.muted }}>{urgent ? `Degdeg · ${c.category}` : c.category}</Text>
        <Tag text={lbl} tone={tone} />
      </View>
      <Text style={{ fontSize: 16.5, color: t.ink, fontWeight: '500' }}>{needName(c)}</Text>
      <Txt v="small">{[c.for_someone_else ? `codsade: ${c.full_name}` : null, [c.village, c.district].filter(Boolean).join(', ') || null, c.ref_code,
        c.status === 'la caawiyay' && c.follow_up_on ? `dib u eegid ${soDate(c.follow_up_on)}` : ago(c.created_at)].filter(Boolean).join(' · ')}</Txt>
    </Pressable>
  );
}

export function TaskRow({ icon, title, sub, count, onPress, tone, first }: { icon: IconName; title: string; sub: string; count?: number; onPress: () => void; tone?: 'warn' | 'bad'; first?: boolean }) {
  const t = useTheme();
  const c = tone === 'bad' ? t.bad : tone === 'warn' ? t.gold : t.ink;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={count ? `${title}, ${count}` : title}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderTopWidth: first ? 0 : hair, borderTopColor: t.line2, opacity: pressed ? 0.6 : 1 })}>
      <Icon name={icon} size={20} color={t.ink2} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 16, color: t.ink }}>{title}</Text>
        <Text numberOfLines={1} style={{ fontSize: 13.5, color: t.muted }}>{sub}</Text>
      </View>
      {count ? <Text style={{ fontFamily: Fonts.serifMed, fontSize: 19, color: c, fontVariant: ['tabular-nums', 'lining-nums'] }}>{count}</Text> : null}
      <Icon name="chevron" size={16} color={t.muted} />
    </Pressable>
  );
}

/** A staff screen: the header, then content, pull to refresh. */
export function StaffScroll({ header, children, refreshing, onRefresh }: { header: React.ReactNode; children: React.ReactNode; refreshing?: boolean; onRefresh?: () => void }) {
  const t = useTheme();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ paddingBottom: Space.huge }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.muted} colors={[t.pri]} /> : undefined}>
      {header}
      <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', paddingHorizontal: Space.xl, paddingTop: Space.xl, gap: Space.xl }}>{children}</View>
    </ScrollView>
  );
}
