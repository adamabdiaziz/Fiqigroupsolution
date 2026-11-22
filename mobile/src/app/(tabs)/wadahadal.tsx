/**
 * Wada-hadal — talk to Fiqi Group.
 *   Signed-in member  their own WhatsApp-style conversation with the team:
 *                     live messages, read ticks, voice and video calls.
 *   No account        a conversation tied to a private key on this phone,
 *                     and an invitation to create an account for the rest.
 * The screen says who answers, when the office is open and how long a reply
 * usually takes, so nobody is left wondering.
 */
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatHeader, ChatView, placeCall } from '@/components/chat';
import { Fonts, Radius, Space } from '@/constants/theme';
import { chatSeen, forgetChat, markRead, type Msg, myChat, myThreadId, readPublic, sendMember, sendPublic, startChat, subscribeThread, type Thread, threadMessages } from '@/lib/chat';
import { digits } from '@/lib/format';
import { can, useSession } from '@/lib/session';
import { friendly } from '@/lib/supabase';
import { Icon } from '@/ui/icon';
import { Button, Card, Field, Notice, Screen, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

/** Office hours, East Africa Time: 8:00–20:00, Saturday to Thursday. */
function officeOpen(now = new Date()) {
  const eat = new Date(now.getTime() + (now.getTimezoneOffset() + 180) * 60_000);
  const h = eat.getHours();
  return eat.getDay() !== 5 && h >= 8 && h < 20;
}

export default function Chat() {
  const { session, profile } = useSession();
  const [chat, setChat] = useState(myChat());
  if (session && profile && !can.staff(profile)) return <MemberChat me={profile.id} />;
  return chat ? <Conversation token={chat.token} name={chat.name} onReset={() => { forgetChat(); setChat(null); }} /> : <Start onStarted={() => setChat(myChat())} />;
}

/** A member's own conversation with the team. */
function MemberChat({ me }: { me: string }) {
  const t = useTheme();
  const [tid, setTid] = useState<string | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    try {
      const r = await threadMessages(id);
      setThread(r.thread); setMsgs(r.messages); setErr(null);
      if (r.thread?.unread_member) markRead(id).catch(() => {});
    } catch { setErr('Wada-hadalka lama soo dejin karin. Hubi internetka.'); }
  }, []);

  useEffect(() => {
    let off = () => {};
    let poll: ReturnType<typeof setInterval> | undefined;
    myThreadId().then((id) => {
      setTid(id);
      load(id);
      off = subscribeThread(id, (m) => {
        setMsgs((l) => (l && !l.some((x) => x.id === m.id) ? [...l, m] : l));
        if (m.sender === 'shaqaale') markRead(id).catch(() => {});
      }, setThread);
      poll = setInterval(() => load(id), 30_000); // safety net if the live connection drops
    }).catch((e) => setErr(friendly(e as { code?: string; message?: string }, 'Wada-hadalka lama furi karin.')));
    return () => { off(); if (poll) clearInterval(poll); };
  }, [load]);

  const open = officeOpen();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ChatHeader
        title="Kooxda Fiqi Group"
        sub={open ? 'Furan · inta badan saacad gudaheed' : 'Xafiisku wuu xiran yahay · 8:00 ayaan ku jawaabaynaa'}
        avatar={<View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center' }}>
          <Image source={require('@/assets/images/mark.png')} style={{ width: 30, height: 30 }} contentFit="contain" /></View>}
        onVoice={tid ? () => placeCall(tid, 'cod') : undefined}
        onVideo={tid ? () => placeCall(tid, 'muuqaal') : undefined}
      />
      {err ? <View style={{ padding: 10 }}><Notice tone="warn" text={err} /></View> : null}
      {!msgs ? <View style={{ padding: 16, gap: 10 }}><Skeleton h={46} w="65%" /><Skeleton h={46} w="55%" style={{ alignSelf: 'flex-end' }} /></View> : (
        <ChatView
          messages={msgs}
          mine={(m) => m.sender === 'xubin'}
          names={() => 'Fiqi Group'}
          readAt={thread?.staff_read_at}
          header={msgs.length ? null : (
            <View style={{ alignSelf: 'center', maxWidth: 320, backgroundColor: '#FFF8E1', borderRadius: 10, padding: 12, marginBottom: 8 }}>
              <Text style={{ fontSize: 13.5, lineHeight: 19, color: t.ink2, textAlign: 'center' }}>Asc! Halkan ku qor su’aashaada ama codsigaaga. Waxaad sidoo kale wici kartaa kooxda — cod ama muuqaal.</Text>
            </View>
          )}
          onSend={async (body) => {
            if (!tid) return;
            try { await sendMember(tid, body, me); await load(tid); } catch (e) { setErr(friendly(e as { code?: string; message?: string }, 'Lama diri karin.')); }
          }}
          note="Kooxda iyo adiga oo keliya ayaa arka wada-hadalkan. Ha u dirin furahaaga ama PIN-ka lacagta."
          bottomInset={1}
        />
      )}
    </View>
  );
}

function TeamHeader({ compact }: { compact?: boolean }) {
  const t = useTheme();
  const open = officeOpen();
  return (
    <View style={{ alignItems: compact ? 'flex-start' : 'center', gap: 10, paddingVertical: compact ? 4 : 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: compact ? 44 : 64, height: compact ? 44 : 64, borderRadius: compact ? 14 : 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.line }}>
          <Image source={require('@/assets/images/mark.png')} style={{ width: compact ? 34 : 50, height: compact ? 34 : 50 }} contentFit="contain" />
        </View>
        {compact ? (
          <View>
            <Txt v="h3">Kooxda Fiqi Group</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: open ? '#2F8F62' : t.muted }} />
              <Txt v="small">{open ? 'Xafiisku waa furan yahay · inta badan saacad gudaheed' : 'Xafiisku wuu xiran yahay · subaxda ayaan ku jawaabaynaa'}</Txt>
            </View>
          </View>
        ) : null}
      </View>
      {!compact ? (
        <>
          <Txt v="h1" center>Nala soo hadal</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.pill, backgroundColor: open ? t.priSoft : t.surface3 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: open ? '#2F8F62' : t.muted }} />
            <Text style={{ fontSize: 13, fontWeight: '700', color: open ? t.pri : t.muted }}>{open ? 'Hadda waa furan nahay' : 'Hadda waa xiran nahay'}</Text>
          </View>
          <Txt center style={{ maxWidth: 340 }}>Su’aal, codsi ama cabasho — xubin ka mid ah kooxda ayaa kuu jawaabaysa. Inta badan waxaan ku jawaabnaa saacad gudaheed, 8:00–20:00 (Sabti–Khamiis).</Txt>
        </>
      ) : null}
    </View>
  );
}

function Start({ onStarted }: { onStarted: () => void }) {
  const t = useTheme();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const topics = ['Deeq iyo lacag-bixin', 'Codsi caawimaad', 'Mutadawac', 'Su’aal kale'];
  const go = async () => {
    if (name.trim().length < 2) return setErr('Geli magacaaga.');
    if (digits(phone).length < 7) return setErr('Geli taleefan sax ah — haddii aan kula soo xiriirno.');
    if (msg.trim().length < 2) return setErr('Qor fariintaada.');
    setBusy(true); setErr(null);
    try { await startChat(name.trim(), phone.trim(), msg.trim()); tap('success'); onStarted(); }
    catch (e) { setErr(friendly(e as { code?: string; message?: string }, 'Lama diri karin. Isku day mar kale.')); }
    finally { setBusy(false); }
  };
  return (
    <Screen top>
      <TeamHeader />
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: t.priTint, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="phone" size={21} color={t.pri2} width={2} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt v="h3">Samee akoon bilaash ah</Txt>
            <Txt v="small">Wada-hadal joogto ah oo taleefan kasta laga arko, iyo wicitaan cod iyo muuqaal ah oo kooxda ah.</Txt>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Samee akoon" small full={false} style={{ flex: 1 }} onPress={() => router.push({ pathname: '/soo-gal', params: { mode: 'signup' } })} />
          <Button title="Soo gal" kind="secondary" small full={false} style={{ flex: 1 }} onPress={() => router.push('/soo-gal')} />
        </View>
      </Card>
      <Text style={{ fontFamily: Fonts.bold, fontSize: 13, color: t.muted, textAlign: 'center' }}>Ama qor fariin akoon la’aan:</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {topics.map((x) => (
          <Pressable key={x} onPress={() => { tap(); setMsg((m) => m || `${x}: `); }}
            style={{ paddingHorizontal: 13, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1, borderColor: t.line2, backgroundColor: t.surface }}>
            <Text style={{ fontSize: 13.5, fontWeight: '600', color: t.ink2 }}>{x}</Text>
          </Pressable>
        ))}
      </View>
      <Field label="Magacaaga" value={name} onChangeText={setName} autoComplete="name" />
      <Field label="Taleefankaaga" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="61 xxx xxxx" hint="Kaliya haddii loo baahdo in lagu soo waco — lama muujiyo." />
      <Field label="Fariintaada" multiline value={msg} onChangeText={setMsg} placeholder="Sidee kuu caawin karnaa?" style={{ minHeight: 110 }} />
      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title="Bilow wada-hadalka" icon="send" loading={busy} onPress={go} haptic="medium" />
      <View style={{ flexDirection: 'row', gap: 10, padding: Space.md, borderRadius: Radius.md, backgroundColor: t.surface2 }}>
        <Icon name="lock" size={16} color={t.muted} />
        <Txt v="small" style={{ flex: 1 }}>Wada-hadalkani wuxuu ku xiran yahay taleefankan oo keliya. Kooxda iyo adiga ayaa arka. Degdeg nolol? Wac isla markiiba.</Txt>
      </View>
    </Screen>
  );
}

function Conversation({ token, name, onReset }: { token: string; name: string; onReset: () => void }) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const last = useRef(0);
  const [err, setErr] = useState<string | null>(null);

  const pull = useCallback(async () => {
    try {
      const fresh = await readPublic(token, last.current);
      if (fresh.length) {
        last.current = fresh[fresh.length - 1].id;
        chatSeen.set(last.current);
        setMsgs((m) => [...m, ...fresh]);
      }
      setErr(null);
    } catch { setErr('Internetka ayaa go’ay — fariimaha cusub way soo dhici doonaan marka uu soo laabto.'); }
  }, [token]);

  useFocusEffect(useCallback(() => {
    pull();
    const id = setInterval(pull, 4000);
    return () => clearInterval(id);
  }, [pull]));
  useEffect(() => { last.current = 0; }, [token]);

  const lastStaff = [...msgs].reverse().find((m) => m.sender === 'shaqaale');
  const waiting = msgs.length > 0 && msgs[msgs.length - 1].sender === 'dadweyne';

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: ins.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Space.lg, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: t.line }}>
        <View style={{ flex: 1 }}><TeamHeader compact /></View>
        <Pressable hitSlop={10} accessibilityLabel="Wada-hadal cusub" onPress={() => Alert.alert('Wada-hadal cusub?', 'Wada-hadalkan wuu ka bixi doonaa taleefankan. Kooxdu way haysaa taariikhdiisa.', [
          { text: 'Maya', style: 'cancel' }, { text: 'Haa, bilow mid cusub', style: 'destructive', onPress: onReset }])}>
          <Icon name="edit" size={20} color={t.pri} />
        </Pressable>
      </View>
      {err ? <View style={{ padding: 10 }}><Notice tone="warn" text={err} /></View> : null}
      <ChatView
        messages={msgs}
        mine={(m) => m.sender === 'dadweyne'}
        names={(m) => (m.sender === 'shaqaale' ? `${m.author_name || 'Fiqi Group'} · Kooxda` : name)}
        onSend={async (body) => { try { await sendPublic(token, body); await pull(); } catch (e) { setErr(friendly(e as { code?: string; message?: string })); } }}
        note={waiting ? (officeOpen() ? `Waa la helay. ${lastStaff ? 'Kooxda ayaa dhawaan kuu jawaabaysa.' : 'Xubin kooxda ka mid ah ayaa kuu jawaabaysa — inta badan saacad gudaheed.'}` : 'Waa la helay. Xafiisku hadda wuu xiran yahay — subaxda 8:00 ayaan ku jawaabaynaa.') : undefined}
        bottomInset={ins.bottom + 84}
      />
    </View>
  );
}
