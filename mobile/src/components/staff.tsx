/**
 * Pieces shared by the staff screens, in the same bright, tactile style as
 * the public app: a solid green header card (so staff always know they are
 * in the workspace), white count tiles inside it, task rows with colour
 * tiles and count badges, and case cards that press down.
 */
import { router } from 'expo-router';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts, MaxWidth, Radius, Space } from '@/constants/theme';
import { ago, soDate } from '@/lib/format';
import { CASE_STATUS, type Case, needName } from '@/lib/staff';
import { Icon, type IconName } from '@/ui/icon';
import { Card, IconTile, Tactile, Tag, Txt, useTheme } from '@/ui/kit';

export function StaffHeader({ eyebrow, title, sub, right, children }: { eyebrow: string; title: string; sub?: string; right?: React.ReactNode; children?: React.ReactNode }) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: ins.top + 10, paddingHorizontal: Space.xl }}>
      <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', backgroundColor: t.pri, borderRadius: Radius.xl, borderBottomWidth: 6, borderBottomColor: t.priDeep, padding: 18, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontFamily: Fonts.heavy, fontSize: 12.5, letterSpacing: 0.8, textTransform: 'uppercase', color: '#FFD780' }}>{eyebrow}</Text>
            <Text style={{ fontFamily: Fonts.black, fontSize: 26, lineHeight: 31, color: '#FFFFFF' }}>{title}</Text>
            {sub ? <Text style={{ fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.9)' }}>{sub}</Text> : null}
          </View>
          {right}
        </View>
        {children}
      </View>
    </View>
  );
}

/** A count tile — white on the green header (dark) or soft green on the page. */
export function Stat({ icon, n, l, warn, onPress, dark }: { icon?: IconName; n: string | number; l: string; warn?: boolean; onPress?: () => void; dark?: boolean }) {
  const t = useTheme();
  const bg = dark ? '#FFFFFF' : warn ? t.goldSoft : t.surface2;
  const edge = dark ? '#BFE6D0' : warn ? '#F5DFA8' : t.line;
  const body = (
    <View style={{ padding: 11, gap: 4 }}>
      {icon ? <Icon name={icon} size={17} color={warn ? t.gold : t.pri2} width={2.2} /> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.black, fontSize: 21, color: warn ? t.bad : t.ink, fontVariant: ['tabular-nums'] }}>{n}</Text>
      <Text numberOfLines={1} style={{ fontFamily: Fonts.heavy, fontSize: 12, color: t.muted }}>{l}</Text>
    </View>
  );
  return (
    <Tactile onPress={onPress} color={bg} edge={edge} radius={Radius.md} label={`${l}: ${n}`} style={{ flex: 1 }} depth={3}>
      {body}
    </Tactile>
  );
}

export function CaseRow({ c }: { c: Case; first?: boolean }) {
  const t = useTheme();
  const [lbl, tone] = CASE_STATUS[c.status] || [c.status, 'mute'];
  const urgent = c.urgency === 'degdeg';
  return (
    <Card onPress={() => router.push({ pathname: '/portal/codsi/[id]', params: { id: c.id } })} style={urgent ? { borderColor: '#F5C2C6', backgroundColor: '#FFF7F8' } : undefined}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 }}>
        <Txt v="eyebrow" color={urgent ? t.bad : undefined}>{c.category}</Txt>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {urgent ? <Tag text="Degdeg" tone="bad" /> : null}
          <Tag text={lbl} tone={tone} />
        </View>
      </View>
      <Txt v="h3">{needName(c)}</Txt>
      <Txt v="small" style={{ marginTop: 2 }}>{[c.for_someone_else ? `codsade: ${c.full_name}` : null, [c.village, c.district].filter(Boolean).join(', ') || null, c.ref_code,
        c.status === 'la caawiyay' && c.follow_up_on ? `dib u eegid ${soDate(c.follow_up_on)}` : ago(c.created_at)].filter(Boolean).join(' · ')}</Txt>
    </Card>
  );
}

export function TaskRow({ icon, title, sub, count, onPress, tone }: { icon: IconName; title: string; sub: string; count?: number; onPress: () => void; tone?: 'warn' | 'bad'; first?: boolean }) {
  const t = useTheme();
  const cat = tone === 'bad' ? 'Caafimaad' : tone === 'warn' ? 'Cunto' : 'Kale';
  const badge = tone === 'bad' ? t.badBright : tone === 'warn' ? '#D9650A' : t.pri;
  return (
    <Tactile onPress={onPress} color={t.surface} edge={t.line} border={t.line} radius={Radius.lg} label={count ? `${title}, ${count}` : title}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 }}>
        <IconTile icon={icon} cat={cat} size={42} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: Fonts.heavy, fontSize: 15.5, color: t.ink }}>{title}</Text>
          <Text numberOfLines={1} style={{ fontSize: 13, color: t.muted }}>{sub}</Text>
        </View>
        {count ? (
          <View style={{ minWidth: 30, height: 30, borderRadius: 15, paddingHorizontal: 8, backgroundColor: badge, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#FFFFFF', fontFamily: Fonts.black, fontSize: 14 }}>{count}</Text>
          </View>
        ) : null}
        <Icon name="chevron" size={17} color={t.line2} width={2.4} />
      </View>
    </Tactile>
  );
}

/** A staff screen: the header card, then content, pull to refresh. */
export function StaffScroll({ header, children, refreshing, onRefresh }: { header: React.ReactNode; children: React.ReactNode; refreshing?: boolean; onRefresh?: () => void }) {
  const t = useTheme();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ paddingBottom: Space.huge }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.pri} colors={[t.pri]} /> : undefined}>
      {header}
      <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', paddingHorizontal: Space.xl, paddingTop: Space.xl, gap: Space.lg }}>{children}</View>
    </ScrollView>
  );
}
