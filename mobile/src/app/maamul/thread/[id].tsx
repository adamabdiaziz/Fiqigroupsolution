/**
 * One conversation, staff side — a member of the public, or the team room.
 * New messages arrive live (Supabase Realtime); opening the thread marks it
 * read; a public thread can be closed and reopens if they write again.
 */
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { ChatView } from '@/components/chat';
import { type Msg, markRead, sendStaff, subscribeChat, type Thread, threadMessages } from '@/lib/chat';
import { useDesk } from '@/lib/desk';
import { intlPhone } from '@/lib/format';
import { useSession } from '@/lib/session';
import { friendly, supabase } from '@/lib/supabase';
import { Icon } from '@/ui/icon';
import { Notice, Skeleton, tap, useTheme } from '@/ui/kit';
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
  const person = desk?.person || {};
  const setStatus = async (status: 'furan' | 'xiran') => {
    tap();
    const { error } = await supabase.from('chat_threads').update({ status }).eq('id', String(id));
    if (error) return toast(friendly(error, error.message), 'bad');
    toast(status === 'xiran' ? 'Wada-hadalka waa la xiray' : 'Waa la furay'); load(); refresh();
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Stack.Screen options={{
        title: team ? 'Kooxda Fiqi Group' : thread?.name || 'Wada-hadal',
        headerRight: () => thread && !team ? (
          <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center', paddingRight: 6 }}>
            {thread.phone ? <Pressable hitSlop={10} accessibilityLabel="Wac" onPress={() => Linking.openURL(`tel:+${intlPhone(thread.phone)}`)}><Icon name="phone" size={20} color={t.pri} /></Pressable> : null}
            <Pressable hitSlop={10} onPress={() => setStatus(thread.status === 'furan' ? 'xiran' : 'furan')}>
              <Text style={{ color: t.pri, fontWeight: '700' }}>{thread.status === 'furan' ? 'Xir' : 'Fur'}</Text>
            </Pressable>
          </View>
        ) : null,
      }} />
      {err ? <View style={{ padding: 12 }}><Notice tone="warn" text={err} /></View> : null}
      {!msgs ? <View style={{ padding: 16, gap: 10 }}><Skeleton h={50} w="70%" r={18} /><Skeleton h={50} w="60%" r={18} style={{ alignSelf: 'flex-end' }} /></View> : (
        <ChatView
          messages={msgs}
          mine={(m) => m.sender === 'shaqaale' && m.author === profile?.id}
          names={(m) => (m.sender === 'dadweyne' ? thread?.name || 'Qof' : person[m.author || ''] || 'Shaqaale')}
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
