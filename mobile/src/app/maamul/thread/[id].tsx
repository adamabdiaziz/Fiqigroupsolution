/**
 * One conversation, staff side — a member (with voice/video calls and read
 * ticks), a member of the public without an account, or the team room.
 * New messages arrive live (Supabase Realtime); opening the thread marks it
 * read; a conversation can be closed and reopens if they write again.
 */
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { ChatHeader, ChatView, placeCall } from '@/components/chat';
import { Fonts } from '@/constants/theme';
import { type Msg, markRead, sendStaff, subscribeChat, type Thread, threadMessages } from '@/lib/chat';
import { useDesk } from '@/lib/desk';
import { intlPhone } from '@/lib/format';
import { useSession } from '@/lib/session';
import { friendly, supabase } from '@/lib/supabase';
import { Icon } from '@/ui/icon';
import { Avatar, Notice, Skeleton, tap, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const toast = useToast();
  const { profile } = useSession();
  const { desk, refresh } = useDesk();
  const [thread, setThread] = useState<Thread | null>(null);
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await threadMessages(String(id));
      setThread(r.thread); setMsgs(r.messages); setErr(null);
      if (r.thread?.unread_staff) { await markRead(String(id)); refresh(); }
    } catch { setErr('Wada-hadalka lama soo dejin karin.'); }
  }, [id, refresh]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const off = subscribeChat((table, row) => {
      if (table === 'chat_messages' && row.thread_id === id) {
        setMsgs((m) => (m && !m.some((x) => x.id === row.id) ? [...m, row as unknown as Msg] : m));
        markRead(String(id)).catch(() => {});
      }
      if (table === 'chat_threads' && row.id === id) setThread(row as unknown as Thread);
    });
    // A slow safety net in case the live connection drops.
    const poll = setInterval(load, 20_000);
    return () => { clearTimeout(first); off(); clearInterval(poll); };
  }, [id, load]);

  const team = thread?.kind === 'koox';
  const member = thread?.kind === 'xubin';
  const person = desk?.person || {};
  const setStatus = async (status: 'furan' | 'xiran') => {
    tap();
    const { error } = await supabase.from('chat_threads').update({ status }).eq('id', String(id));
    if (error) return toast(friendly(error, error.message), 'bad');
    toast(status === 'xiran' ? 'Wada-hadalka waa la xiray' : 'Waa la furay'); load(); refresh();
  };
  const title = team ? 'Kooxda Fiqi Group' : thread?.name || 'Wada-hadal';

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ChatHeader
        title={title}
        sub={team ? 'Shaqaalaha oo keliya' : member ? 'Xubin · akoon leh' : thread?.phone ? `Akoon la’aan · ${thread.phone}` : 'Akoon la’aan'}
        avatar={<Avatar name={title} size={40} />}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/maamul/wadahadal'))}
        onVoice={member ? () => placeCall(String(id), 'cod') : undefined}
        onVideo={member ? () => placeCall(String(id), 'muuqaal') : undefined}
        right={thread && !team ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {!member && thread.phone ? (
              <Pressable hitSlop={8} accessibilityLabel="Wac taleefanka" onPress={() => Linking.openURL(`tel:+${intlPhone(thread.phone)}`)} style={{ padding: 9 }}>
                <Icon name="phone" size={22} color={t.pri2} width={2} />
              </Pressable>
            ) : null}
            <Pressable hitSlop={8} onPress={() => setStatus(thread.status === 'furan' ? 'xiran' : 'furan')} style={{ paddingHorizontal: 8, paddingVertical: 6 }}>
              <Text style={{ color: t.pri2, fontFamily: Fonts.heavy }}>{thread.status === 'furan' ? 'Xir' : 'Fur'}</Text>
            </Pressable>
          </View>
        ) : null}
      />
      {err ? <View style={{ padding: 12 }}><Notice tone="warn" text={err} /></View> : null}
      {!msgs ? <View style={{ padding: 16, gap: 10 }}><Skeleton h={46} w="65%" /><Skeleton h={46} w="55%" style={{ alignSelf: 'flex-end' }} /></View> : (
        <ChatView
          messages={msgs}
          mine={(m) => m.sender === 'shaqaale' && m.author === profile?.id}
          names={(m) => (m.sender === 'dadweyne' || m.sender === 'xubin' ? thread?.name || 'Qof' : person[m.author || ''] || 'Shaqaale')}
          readAt={member ? thread?.member_read_at : null}
          onSend={async (body) => {
            try {
              await sendStaff(String(id), body, profile!.id);
              const r = await threadMessages(String(id)); setMsgs(r.messages);
            } catch (e) { toast(friendly(e as { code?: string; message?: string }, 'Lama diri karin.'), 'bad'); }
          }}
          note={team ? 'Qolka kooxda — shaqaalaha oo keliya ayaa arka.' : thread?.status === 'xiran' ? 'Wada-hadalkan waa la xiray. Haddii uu qofku mar kale qoro, wuu furmayaa.' : 'Qofku wuxuu jawaabtaada ku arkayaa app-ka. Ha weydiin furaha ama PIN-ka lacagta.'}
        />
      )}
    </View>
  );
}
