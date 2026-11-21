/** Pieces shared by the staff screens: the dark workspace header, a stat tile, a case row, a list row. */
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxWidth, Radius, Space } from '@/constants/theme';
import { ago, soDate } from '@/lib/format';
import { CASE_STATUS, type Case, needName } from '@/lib/staff';
import { Icon, type IconName } from '@/ui/icon';
import { Card, Tag, tap, Txt, useTheme } from '@/ui/kit';

/** The workspace header: deep green, gold accents — staff always know which side of the app they are on. */
export function StaffHeader({ eyebrow, title, sub, right, children }: { eyebrow: string; title: string; sub?: string; right?: React.ReactNode; children?: React.ReactNode }) {
  const ins = useSafeAreaInsets();
  return (
    <LinearGradient colors={['#0E1C17', '#1C3A30']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ paddingTop: ins.top + 14, paddingBottom: 22, paddingHorizontal: Space.xl, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }}>
      <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: '#E8C987', fontSize: 11.5, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' }}>{eyebrow}</Text>
            <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 28, lineHeight: 33 }}>{title}</Text>
            {sub ? <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 13.5, lineHeight: 19 }}>{sub}</Text> : null}
          </View>
          {right}
        </View>
        {children}
      </View>
    </LinearGradient>
  );
}

export function Stat({ icon, n, l, warn, onPress, dark }: { icon: IconName; n: string | number; l: string; warn?: boolean; onPress?: () => void; dark?: boolean }) {
  const t = useTheme();
  return (
    <Pressable disabled={!onPress} onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => ({ flex: 1, padding: 13, gap: 6, borderRadius: Radius.lg, borderWidth: 1, transform: [{ scale: pressed ? 0.97 : 1 }],
        borderColor: dark ? 'rgba(255,255,255,0.1)' : warn ? t.gold : t.line,
        backgroundColor: dark ? 'rgba(255,255,255,0.07)' : warn ? t.goldSoft : t.surface })}>
      <Icon name={icon} size={18} color={dark ? (warn ? '#E8C987' : 'rgba(255,255,255,0.6)') : warn ? t.gold : t.muted} />
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 22, fontWeight: '800', color: dark ? '#fff' : t.ink, fontVariant: ['tabular-nums'] }}>{n}</Text>
      <Text numberOfLines={1} style={{ fontSize: 11.5, fontWeight: '600', color: dark ? 'rgba(255,255,255,0.65)' : t.ink2 }}>{l}</Text>
    </Pressable>
  );
}

export function CaseRow({ c }: { c: Case }) {
  const t = useTheme();
  const [lbl, tone] = CASE_STATUS[c.status] || [c.status, 'mute'];
  return (
    <Card onPress={() => router.push({ pathname: '/portal/codsi/[id]', params: { id: c.id } })}
      style={c.urgency === 'degdeg' ? { borderLeftWidth: 4, borderLeftColor: t.bad } : undefined}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <Txt v="eyebrow">{c.category}</Txt>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {c.urgency === 'degdeg' ? <Tag text="Degdeg" tone="bad" /> : null}
          <Tag text={lbl} tone={tone} />
        </View>
      </View>
      <Txt v="h3">{needName(c)}</Txt>
      <Txt v="small">{[c.for_someone_else ? `codsade: ${c.full_name}` : null, [c.village, c.district].filter(Boolean).join(', ') || null, c.ref_code,
        c.status === 'la caawiyay' && c.follow_up_on ? `dib u eegid ${soDate(c.follow_up_on)}` : ago(c.created_at)].filter(Boolean).join(' · ')}</Txt>
    </Card>
  );
}

export function TaskRow({ icon, title, sub, count, onPress, tone }: { icon: IconName; title: string; sub: string; count?: number; onPress: () => void; tone?: 'warn' | 'bad' }) {
  const t = useTheme();
  const c = tone === 'bad' ? t.bad : tone === 'warn' ? t.gold : t.pri;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: Radius.lg, borderWidth: 1, borderColor: t.line,
        backgroundColor: pressed ? t.surface2 : t.surface })}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: tone ? (tone === 'bad' ? t.badSoft : t.goldSoft) : t.priSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} color={c} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: t.ink }}>{title}</Text>
        <Text numberOfLines={1} style={{ fontSize: 12.5, color: t.muted }}>{sub}</Text>
      </View>
      {count ? <View style={{ minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 7, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12.5 }}>{count}</Text></View> : null}
      <Icon name="chevron" size={16} color={t.muted} />
    </Pressable>
  );
}

/** A staff screen: the dark header, then content on the light surface, pull to refresh. */
export function StaffScroll({ header, children, refreshing, onRefresh }: { header: React.ReactNode; children: React.ReactNode; refreshing?: boolean; onRefresh?: () => void }) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ paddingBottom: ins.bottom + 120 }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor="#E8C987" colors={[t.pri]} /> : undefined}>
      {header}
      <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', paddingHorizontal: Space.xl, paddingTop: Space.xl, gap: Space.lg }}>{children}</View>
    </ScrollView>
  );
}
