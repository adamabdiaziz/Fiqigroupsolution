/** Staff inbox: conversations with the public (unread first, live), and the team room. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { StaffHeader, StaffScroll } from '@/components/staff';
import { Radius } from '@/constants/theme';
import type { Thread } from '@/lib/chat';
import { useDesk } from '@/lib/desk';
import { ago } from '@/lib/format';
import { Icon } from '@/ui/icon';
import { Avatar, Card, Empty, Segmented, tap, useTheme } from '@/ui/kit';

export default function Inbox() {
  const t = useTheme();
  const { desk, refreshing, refresh } = useDesk();
  const [f, setF] = useState<'furan' | 'xiran'>('furan');
  const threads = (desk?.threads || []).filter((x) => x.kind === 'dadweyne');
  const team = (desk?.threads || []).find((x) => x.kind === 'koox');
  const list = threads.filter((x) => x.status === f).sort((a, b) => (b.unread_staff > 0 ? 1 : 0) - (a.unread_staff > 0 ? 1 : 0) || b.last_message_at.localeCompare(a.last_message_at));
  const waiting = threads.filter((x) => x.status === 'furan' && x.last_from === 'dadweyne').length;

  return (
    <StaffScroll refreshing={refreshing} onRefresh={refresh} header={
      <StaffHeader eyebrow="Wada-hadal" title="Fariimaha" sub={waiting ? `${waiting} qof ayaa sugaya jawaab. Ujeeddadu waa saacad gudaheed.` : 'Qof jawaab sugaya ma jiro.'} />
    }>
      {team ? (
        <Pressable onPress={() => { tap(); router.push({ pathname: '/maamul/thread/[id]', params: { id: team.id } }); }} accessibilityRole="button"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: Radius.lg, backgroundColor: t.priDeep, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
          <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: "rgba(255,176,32,0.2)", alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="team" size={22} color={t.goldBright} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15.5 }}>Kooxda Fiqi Group</Text>
            <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13 }}>{team.last_preview || 'Qolka shaqaalaha'} · {ago(team.last_message_at)}</Text>
          </View>
          <Icon name="chevron" size={16} color="rgba(255,255,255,0.6)" />
        </Pressable>
      ) : null}

      <Segmented options={[['furan', `Furan · ${threads.filter((x) => x.status === 'furan').length}`], ['xiran', 'La xiray']]} value={f} onChange={setF} />
      {list.length ? (
        <View style={{ borderRadius: Radius.lg, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface, overflow: 'hidden' }}>
          {list.map((x, i) => <Animated.View key={x.id} entering={FadeInDown.delay(Math.min(i, 8) * 35)}><Row x={x} last={i === list.length - 1} /></Animated.View>)}
        </View>
      ) : <Card><Empty icon="chat" title={f === 'furan' ? 'Wada-hadal furan ma jiro' : 'Weli lama xirin'} text="Marka qof ka soo qoro tabka “Wada-hadal” ee app-ka, halkan ayuu ka muuqanayaa — si toos ah." /></Card>}
    </StaffScroll>
  );
}

function Row({ x, last }: { x: Thread; last: boolean }) {
  const t = useTheme();
  const unread = x.unread_staff > 0;
  return (
    <Pressable onPress={() => { tap(); router.push({ pathname: '/maamul/thread/[id]', params: { id: x.id } }); }} accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: pressed ? t.surface2 : 'transparent', borderBottomWidth: last ? 0 : 1, borderBottomColor: t.line })}>
      <Avatar name={x.name} size={44} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, fontWeight: unread ? '800' : '700', color: t.ink }}>{x.name || 'Qof'}{x.kind === 'xubin' ? ' · Xubin' : ''}</Text>
          <Text style={{ fontSize: 12, color: unread ? t.pri : t.muted, fontWeight: unread ? '700' : '400' }}>{ago(x.last_message_at)}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 13.5, color: unread ? t.ink2 : t.muted, fontWeight: unread ? '600' : '400' }}>
            {x.last_from === 'shaqaale' ? 'Adiga: ' : ''}{x.last_preview}
          </Text>
          {unread ? <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: t.pri, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: t.onPri, fontSize: 11.5, fontWeight: '800' }}>{x.unread_staff}</Text></View> : null}
        </View>
      </View>
    </Pressable>
  );
}
