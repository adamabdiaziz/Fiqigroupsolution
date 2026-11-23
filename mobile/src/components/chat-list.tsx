/**
 * The chat list, WhatsApp-style: groups and private chats, newest first,
 * with the last message, its time and an unread count. Members see their
 * help line to the team pinned at the top. Updates live.
 */
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Fonts, Radius } from '@/constants/theme';
import { type ChatItem, chatTitle, myChats, myThreadId, subscribeMyChats } from '@/lib/chat';
import { friendly } from '@/lib/supabase';
import { Icon } from '@/ui/icon';
import { Avatar, Empty, Skeleton, tap, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

const when = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const days = Math.floor((today.getTime() - d.getTime()) / 864e5);
  if (days < 7) return ['Axad', 'Isniin', 'Talaado', 'Arbaco', 'Khamiis', 'Jimco', 'Sabti'][d.getDay()];
  return `${d.getDate()}/${d.getMonth() + 1}`;
};

export function ChatList({ staff, onCount }: { staff: boolean; onCount?: (unread: number) => void }) {
  const t = useTheme();
  const toast = useToast();
  const [items, setItems] = useState<ChatItem[] | null>(null);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try {
      const l = await myChats();
      setItems(l);
      onCount?.(l.reduce((s, x) => s + (x.unread || 0), 0));
    } catch { setItems((x) => x ?? []); }
  }, [onCount]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = subscribeMyChats(() => { clearTimeout(timer); timer = setTimeout(load, 400); });
    return () => { off(); clearTimeout(timer); };
  }, [load]);

  const openHelp = async () => {
    try { const id = await myThreadId(); router.push({ pathname: '/chat/[id]', params: { id } }); }
    catch (e) { toast(friendly(e as { code?: string; message?: string }, 'Lama furi karin.'), 'bad'); }
  };

  if (!items) return <View style={{ padding: 16, gap: 12 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={58} />)}</View>;
  const s = q.trim().toLowerCase();
  const help = items.find((x) => x.kind === 'xubin');
  const rest = items.filter((x) => x.kind !== 'xubin' && (!s || chatTitle(x, staff).toLowerCase().includes(s) || (x.last_preview || '').toLowerCase().includes(s)));

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 6, paddingHorizontal: 14, minHeight: 44, borderRadius: Radius.pill, backgroundColor: t.surface2 }}>
        <Icon name="search" size={18} color={t.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Raadi" placeholderTextColor={t.muted} accessibilityLabel="Raadi wada-hadal"
          style={{ flex: 1, fontSize: 16, color: t.ink }} />
      </View>
      {!staff && !s ? (
        <Row title="Kooxda Fiqi Group" sub={help?.last_preview || 'Caawimaad, su’aalo, lacag — si gaar ah'} time={help ? when(help.last_message_at) : ''} unread={help?.unread || 0}
          pinned avatar={<View style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: t.line, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
            <Image source={require('@/assets/images/mark.png')} style={{ width: 38, height: 38 }} contentFit="contain" /></View>}
          onPress={openHelp} />
      ) : null}
      {rest.length ? rest.map((x) => (
        <Row key={x.id} title={chatTitle(x, staff)}
          sub={x.last_preview || (x.kind === 'bulsho' ? `${x.members} xubin` : '')}
          time={when(x.last_message_at)} unread={x.unread}
          muted={x.kind === 'bulsho' && !x.joined}
          avatar={x.kind === 'bulsho' ? (
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: t.priTint, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="people" size={25} color={t.pri2} width={2} />
            </View>
          ) : <Avatar name={chatTitle(x, staff)} size={52} />}
          onPress={() => router.push({ pathname: '/chat/[id]', params: { id: x.id } })} />
      )) : s ? <Empty icon="search" title="Waxba lama helin" /> : null}
    </View>
  );
}

function Row({ title, sub, time, unread, avatar, onPress, pinned, muted }: {
  title: string; sub: string; time: string; unread: number; avatar: React.ReactNode; onPress: () => void; pinned?: boolean; muted?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={unread ? `${title}, ${unread} cusub` : title}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? t.surface2 : 'transparent' })}>
      {avatar}
      <View style={{ flex: 1, minWidth: 0, gap: 3, borderBottomWidth: 1, borderBottomColor: t.line, paddingBottom: 12, paddingTop: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.heavy, fontSize: 16.5, color: muted ? t.muted : t.ink }}>{title}</Text>
          <Text style={{ fontSize: 12.5, color: unread ? t.pri2 : t.muted, fontFamily: unread ? Fonts.heavy : undefined }}>{time}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {pinned ? <Icon name="pin" size={14} color={t.muted} width={2} /> : null}
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 14.5, color: t.muted }}>{sub}</Text>
          {unread ? (
            <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: t.pri, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontFamily: Fonts.black }}>{unread > 99 ? '99+' : unread}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
