/**
 * One conversation — a group, a private chat or a member's help line — for
 * members and staff alike, WhatsApp-style.
 *   Header: name, members / status, call buttons (tap a group's name for its info).
 *   A running group call shows a green "Ku biir" bar.
 *   Long-press a message: delete (yours, or any as a group admin), report,
 *   or message the sender privately. Tap a name in a group to message or
 *   block that person.
 */
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, Text, View } from 'react-native';

import { ChatHeader, ChatView, placeCall } from '@/components/chat';
import { Fonts } from '@/constants/theme';
import { type CallRow, runningGroupCall } from '@/lib/calls';
import {
  chatTitle, deleteMessage, markRead, type Msg, myBlocks, openDM, people, type Person, reportMessage, sendMessage, setBlocked,
  subscribeThread, type Thread, threadMessages,
} from '@/lib/chat';
import { can, useSession } from '@/lib/session';
import { friendly, supabase } from '@/lib/supabase';
import { Icon } from '@/ui/icon';
import { Avatar, Notice, Skeleton, tap, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

/** A small menu: native sheet on iOS, alert buttons elsewhere. */
function menu(title: string, options: { label: string; danger?: boolean; run: () => void }[]) {
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options: [...options.map((o) => o.label), 'Ka noqo'], cancelButtonIndex: options.length, destructiveButtonIndex: options.findIndex((o) => o.danger) },
      (i) => { if (i < options.length) options[i].run(); });
  } else {
    Alert.alert(title, undefined, [...options.map((o) => ({ text: o.label, style: o.danger ? 'destructive' as const : 'default' as const, onPress: o.run })), { text: 'Ka noqo', style: 'cancel' as const }]);
  }
}

export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const toast = useToast();
  const { profile } = useSession();
  const me = profile?.id || '';
  const staff = can.staff(profile);
  const [thread, setThread] = useState<Thread | null>(null);
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [crowd, setCrowd] = useState<Person[]>([]);
  const [blocked, setBlockedSet] = useState<Set<string>>(new Set());
  const [live, setLive] = useState<CallRow | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await threadMessages(String(id));
      if (!r.thread) { setErr('Wada-hadalkan lama helin, ama ma ku jirtid.'); setMsgs([]); return; }
      setThread(r.thread); setMsgs(r.messages); setErr(null);
      markRead(String(id)).catch(() => {});
      if (r.thread.kind === 'bulsho' || r.thread.kind === 'gaar') setCrowd(await people(String(id)));
      if (r.thread.kind === 'bulsho') setLive(await runningGroupCall(String(id)));
    } catch { setErr('Wada-hadalka lama soo dejin karin. Hubi internetka.'); }
  }, [id]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    myBlocks().then(setBlockedSet).catch(() => {});
    const off = subscribeThread(String(id), (m) => {
      setMsgs((l) => (l && !l.some((x) => x.id === m.id) ? [...l, m] : l));
      if (m.author !== me) markRead(String(id)).catch(() => {});
      if (m.kind === 'nidaam' || m.kind === 'wac') runningGroupCall(String(id)).then(setLive).catch(() => {});
    }, setThread);
    // Deletions arrive as updates.
    const ch = supabase.channel(`del-${id}-${Math.random().toString(36).slice(2, 7)}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `thread_id=eq.${id}` }, (p) => {
        const m = p.new as Msg;
        setMsgs((l) => l?.map((x) => (x.id === m.id ? m : x)) ?? l);
      }).subscribe();
    const poll = setInterval(load, 30_000); // safety net if the live connection drops
    return () => { clearTimeout(first); off(); void supabase.removeChannel(ch); clearInterval(poll); };
  }, [id, me, load]);
  useFocusEffect(useCallback(() => { if (thread?.kind === 'bulsho') runningGroupCall(String(id)).then(setLive).catch(() => {}); }, [id, thread?.kind]));

  if (!thread) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <Stack.Screen options={{ headerShown: false }} />
        <ChatHeader title="Wada-hadal" avatar={<Avatar name="?" size={40} />} onBack={() => router.back()} />
        {err ? <View style={{ padding: 16 }}><Notice tone="warn" text={err} /></View> : <View style={{ padding: 16, gap: 10 }}><Skeleton h={46} w="65%" /><Skeleton h={46} w="55%" style={{ alignSelf: 'flex-end' }} /></View>}
      </View>
    );
  }

  const group = thread.kind === 'bulsho';
  const dm = thread.kind === 'gaar';
  const other = dm ? crowd.find((x) => x.user_id !== me) : undefined;
  const title = dm ? other?.full_name || 'Qof' : chatTitle({ kind: thread.kind, name: thread.name, other_name: null }, staff);
  const myRole = crowd.find((x) => x.user_id === me)?.role;
  const admin = staff || myRole === 'maamule';
  const blockedOther = !!other && blocked.has(other.user_id);
  const canWrite = !(group && thread.admins_only && !admin) && !blockedOther;
  const sub = group ? `${crowd.length} xubin${live ? ' · wicitaan ayaa socda' : ''}` : dm ? (other?.is_staff ? 'Shaqaalaha Fiqi Group' : 'Xubin') : staff ? 'Xubin · khadka caawimaadda' : 'Khadka caawimaadda · inta badan saacad gudaheed';

  const dmWith = async (userId: string) => {
    try { const tid = await openDM(userId); router.push({ pathname: '/chat/[id]', params: { id: tid } }); }
    catch (e) { toast(friendly(e as { code?: string; message?: string }, 'Lama furi karin.'), 'bad'); }
  };
  const personMenu = (userId: string, name: string) => {
    if (userId === me) return;
    const isBlocked = blocked.has(userId);
    menu(name, [
      { label: 'Fariin gaar ah', run: () => { void dmWith(userId); } },
      { label: isBlocked ? 'Ka qaad xannibaadda' : 'Xannib', danger: !isBlocked, run: async () => {
        try { await setBlocked(userId, !isBlocked); setBlockedSet(await myBlocks()); toast(isBlocked ? 'Xannibaadda waa laga qaaday' : `${name} waa la xannibay — fariin gaar ah kuuma soo diri karo`); }
        catch (e) { toast(friendly(e as { code?: string; message?: string }), 'bad'); }
      } },
    ]);
  };
  const messageMenu = (m: Msg) => {
    const mineMsg = m.author === me;
    const opts: { label: string; danger?: boolean; run: () => void }[] = [];
    if (group && !mineMsg && m.author) opts.push({ label: `Fariin gaar ah u dir ${m.author_name?.split(' ')[0] || 'qofkan'}`, run: () => { void dmWith(m.author!); } });
    if (mineMsg || (group && admin)) opts.push({ label: 'Tirtir', danger: true, run: async () => {
      try { await deleteMessage(m.id); toast('Fariinta waa la tirtiray'); } catch (e) { toast(friendly(e as { code?: string; message?: string }), 'bad'); }
    } });
    if (!mineMsg) opts.push({ label: 'Warbixi (u sheeg maamulka)', danger: true, run: () => {
      Alert.alert('Warbixi fariintan?', 'Nuqul fariintan ah ayaa loo dirayaa maamulka Fiqi Group si ay u eegaan.', [
        { text: 'Ka noqo', style: 'cancel' },
        { text: 'Warbixi', style: 'destructive', onPress: async () => {
          try { await reportMessage(m.id, ''); toast('Mahadsanid — maamulka ayaa eegaya'); } catch (e) { toast(friendly(e as { code?: string; message?: string }), 'bad'); }
        } },
      ]);
    } });
    if (opts.length) menu(m.author_name || 'Fariin', opts);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Pressable disabled={!group} onPress={() => router.push({ pathname: '/koox/[id]', params: { id: String(id) } })}>
        <ChatHeader
          title={title}
          sub={sub}
          avatar={group ? (
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.priTint, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="people" size={21} color={t.pri2} width={2} />
            </View>
          ) : <Avatar name={title} size={40} />}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/wadahadal'))}
          onVoice={canWrite ? () => placeCall(String(id), 'cod', title) : undefined}
          onVideo={canWrite ? () => placeCall(String(id), 'muuqaal', title) : undefined}
        />
      </Pressable>

      {live ? (
        <Pressable onPress={() => { tap('medium'); router.push({ pathname: '/wac/[id]', params: { id: live.id, title } }); }}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: t.pri, opacity: pressed ? 0.85 : 1 })}>
          <Icon name={live.media === 'muuqaal' ? 'video' : 'phone'} size={19} color="#FFFFFF" width={2} />
          <Text style={{ flex: 1, color: '#FFFFFF', fontFamily: Fonts.heavy, fontSize: 15 }}>Wicitaan kooxeed ayaa socda</Text>
          <Text style={{ color: '#FFFFFF', fontFamily: Fonts.black, fontSize: 15 }}>Ku biir</Text>
        </Pressable>
      ) : null}
      {err ? <View style={{ padding: 10 }}><Notice tone="warn" text={err} /></View> : null}

      {!msgs ? <View style={{ padding: 16, gap: 10 }}><Skeleton h={46} w="65%" /><Skeleton h={46} w="55%" style={{ alignSelf: 'flex-end' }} /></View> : (
        <ChatView
          messages={msgs}
          mine={(m) => m.author === me && m.kind !== 'nidaam'}
          names={(m) => (group ? m.author_name || 'Qof' : thread.kind === 'xubin' && !staff ? 'Fiqi Group' : null)}
          colorNames={group}
          readAt={dm ? null : thread.kind === 'xubin' ? (staff ? thread.member_read_at : thread.staff_read_at) : null}
          onLongPress={messageMenu}
          onName={group ? (m) => { if (m.author) personMenu(m.author, m.author_name || 'Qof'); } : undefined}
          disabled={blockedOther ? 'Waad xannibtay qofkan. Ka qaad xannibaadda si aad fariin ugu dirto.' : !canWrite ? 'Kooxdan maamulayaasha oo keliya ayaa wax ku qora.' : null}
          header={msgs.length ? null : (
            <View style={{ alignSelf: 'center', maxWidth: 320, backgroundColor: '#FFF8E1', borderRadius: 10, padding: 12, marginBottom: 8 }}>
              <Text style={{ fontSize: 13.5, lineHeight: 19, color: t.ink2, textAlign: 'center' }}>
                {group ? 'Kooxda waa la furay. Is-ixtiraam — fariimaha xun waa la tirtiraa.' : dm ? 'Fariimahaan adiga iyo qofkan oo keliya ayaa arka.' : 'Halkan ku qor su’aashaada — kooxda ayaa kuu jawaabaysa.'}
              </Text>
            </View>
          )}
          onSend={async (body) => {
            try { await sendMessage(String(id), body, me, staff); }
            catch (e) { toast(friendly(e as { code?: string; message?: string }, 'Lama diri karin.'), 'bad'); }
          }}
          note={dm ? 'Fariimahaan adiga iyo qofkan oo keliya ayaa arka. Ha u dirin furahaaga ama PIN-ka lacagta.' : undefined}
        />
      )}
    </View>
  );
}
