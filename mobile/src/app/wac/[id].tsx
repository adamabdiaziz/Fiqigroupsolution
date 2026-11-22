/**
 * The call screen, full screen like WhatsApp's:
 *   /wac/cusub?thread=…&media=cod|muuqaal   place a call
 *   /wac/<id>?incoming=1                     a call ringing for me
 * Voice calls show the other side's picture and a timer; video calls show
 * them full screen with my camera in a corner. Controls: mute, camera on/off,
 * flip camera, hang up. Staff can't "decline" a member's call (a colleague
 * may take it) — they just close the screen.
 */
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StatusBar, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts } from '@/constants/theme';
import {
  activeCall, answerCall, type CallRow, type CallState, callsAvailable, declineCall, getCall, isOver, type Media, startCall, watchCall,
} from '@/lib/calls';
import { can, useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { Icon, type IconName } from '@/ui/icon';
import { Avatar, tap } from '@/ui/kit';

const BG = '#0B2A1E';

export default function CallScreen() {
  const p = useLocalSearchParams<{ id: string; thread?: string; media?: Media; incoming?: string }>();
  const ins = useSafeAreaInsets();
  const { profile } = useSession();
  const side = can.staff(profile) ? 'shaqaale' : 'xubin';
  const [ring, setRing] = useState<CallRow | null>(null);   // incoming, not yet answered
  const [st, setSt] = useState<CallState | null>(activeCall()?.state ?? null);
  const [peer, setPeer] = useState<string>(side === 'xubin' ? 'Kooxda Fiqi Group' : '');
  const [now, setNow] = useState(() => Date.now());
  const started = useRef(false);
  const available = callsAvailable();

  // Who is on the other end.
  const threadId = p.thread || ring?.thread_id || st?.call?.thread_id;
  useEffect(() => {
    if (side !== 'shaqaale' || !threadId) return;
    supabase.from('chat_threads').select('name').eq('id', threadId).maybeSingle().then(({ data }) => setPeer(data?.name || 'Xubin'));
  }, [side, threadId]);

  // Outgoing: place the call once.
  useEffect(() => {
    if (!available || !profile || p.id !== 'cusub' || started.current || !p.thread) return;
    started.current = true;
    startCall(p.thread, p.media === 'muuqaal' ? 'muuqaal' : 'cod', side, profile.id).then((s) => s.subscribe(setSt));
  }, [available, profile, p.id, p.thread, p.media, side]);

  // Incoming: load it and follow it (it may end, or a colleague may answer).
  useEffect(() => {
    if (p.id === 'cusub' || !p.incoming) return;
    let off = () => {};
    getCall(p.id).then((c) => {
      if (!c || isOver(c.status)) { router.back(); return; }
      setRing(c);
      off = watchCall(c.id, (row) => {
        setRing(row);
        if (isOver(row.status) || (row.status === 'socda' && row.answered_by !== profile?.id && !activeCall())) setTimeout(() => router.back(), 900);
      });
    });
    return () => off();
  }, [p.id, p.incoming, profile?.id]);

  // Re-attach to a call already in progress (e.g. the screen was reopened).
  useEffect(() => { const a = activeCall(); if (a && !st) return a.subscribe(setSt); }, [st]);

  // Close a moment after the call ends; tick the timer.
  useEffect(() => {
    if (st?.phase === 'dhammaaday') { const id = setTimeout(() => router.back(), 1600); return () => clearTimeout(id); }
    if (st?.phase === 'socda') { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }
  }, [st?.phase]);

  const accept = async () => {
    if (!ring || !profile) return;
    tap('medium');
    const s = await answerCall(ring, side, profile.id);
    setRing(null);
    s.subscribe(setSt);
  };
  const decline = async () => {
    tap();
    if (ring && side === 'xubin') await declineCall(ring);
    router.back();
  };

  const media: Media = st?.media || ring?.media || (p.media === 'muuqaal' ? 'muuqaal' : 'cod');
  const video = media === 'muuqaal';
  const status = useMemo(() => {
    if (!available) return 'Wicitaannadu ma shaqeeyaan nuqulkan app-ka';
    if (ring && !st) return isOver(ring.status) ? 'Wicitaanku wuu dhammaaday' : ring.status === 'socda' ? 'Qof kale ayaa qaatay' : video ? 'Wicitaan muuqaal ah…' : 'Wicitaan cod ah…';
    if (!st) return 'Diyaarinaya…';
    if (st.phase === 'diyaarin') return 'Diyaarinaya…';
    if (st.phase === 'garaacaya') return 'Garaacaya…';
    if (st.phase === 'xiriirinaya') return 'Xiriirinaya…';
    if (st.phase === 'socda' && st.since) { const s = Math.floor((now - st.since) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
    return st.reason || 'Wicitaanku wuu dhammaaday';
  }, [available, ring, st, now, video]);

  // react-native-webrtc's video view, only when this build has it.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const RTCView = available ? (require('react-native-webrtc') as typeof import('react-native-webrtc')).RTCView : null;
  const remoteUrl = st?.remote && video ? (st.remote as unknown as { toURL: () => string }).toURL() : null;
  const localUrl = st?.local && video && !st.camOff ? (st.local as unknown as { toURL: () => string }).toURL() : null;

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <StatusBar barStyle="light-content" />
      {RTCView && remoteUrl ? <RTCView streamURL={remoteUrl} objectFit="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : null}

      <View style={{ flex: 1, paddingTop: ins.top + 40, alignItems: 'center', gap: 14 }}>
        {!remoteUrl ? (
          <View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            {side === 'xubin'
              ? <Image source={require('@/assets/images/mark.png')} style={{ width: 90, height: 90 }} contentFit="contain" />
              : <Avatar name={peer} size={120} />}
          </View>
        ) : null}
        <Text style={{ fontFamily: Fonts.heavy, fontSize: 26, color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: remoteUrl ? 6 : 0 }}>{peer || ' '}</Text>
        <Text style={{ fontFamily: Fonts.bold, fontSize: 16, color: 'rgba(255,255,255,0.85)', fontVariant: ['tabular-nums'] }}>{status}</Text>
        {st && !st.relay && st.phase !== 'dhammaaday' ? <Text style={{ fontSize: 12, color: 'rgba(255,255,255,0.55)' }}>Xiriir toos ah (relay ma jiro)</Text> : null}
        {!available ? (
          <Text style={{ fontSize: 14.5, lineHeight: 21, color: 'rgba(255,255,255,0.85)', textAlign: 'center', paddingHorizontal: 32 }}>
            Wicitaannadu waxay u baahan yihiin nooca cusub ee app-ka Fiqi Group (ma aha Expo Go). Inta ka horreysa, qor fariin.
          </Text>
        ) : null}
      </View>

      {RTCView && localUrl ? (
        <View style={{ position: 'absolute', top: ins.top + 16, right: 16, width: 110, height: 160, borderRadius: 14, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.6)' }}>
          <RTCView streamURL={localUrl} objectFit="cover" mirror style={{ flex: 1 }} />
        </View>
      ) : null}

      <View style={{ paddingBottom: ins.bottom + 36, paddingHorizontal: 30 }}>
        {ring && !st && available && ring.status === 'garaacaya' ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
            <RoundBtn icon="phoneOff" label={side === 'xubin' ? 'Diid' : 'Hadda maya'} bg="#E0434B" onPress={decline} />
            <RoundBtn icon={video ? 'video' : 'phone'} label="Ka jawaab" bg="#13A85F" onPress={accept} />
          </View>
        ) : st && st.phase !== 'dhammaaday' ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-start' }}>
            <RoundBtn icon={st.muted ? 'micOff' : 'mic'} label={st.muted ? 'Shid' : 'Aamusi'} bg={st.muted ? '#FFFFFF' : 'rgba(255,255,255,0.18)'} fg={st.muted ? BG : '#FFFFFF'} onPress={() => activeCall()?.toggleMute()} />
            {video ? <RoundBtn icon={st.camOff ? 'videoOff' : 'video'} label="Kamarad" bg={st.camOff ? '#FFFFFF' : 'rgba(255,255,255,0.18)'} fg={st.camOff ? BG : '#FFFFFF'} onPress={() => activeCall()?.toggleCamera()} /> : null}
            {video ? <RoundBtn icon="flip" label="Bedel" bg="rgba(255,255,255,0.18)" onPress={() => activeCall()?.flipCamera()} /> : null}
            <RoundBtn icon="phoneOff" label="Dhammee" bg="#E0434B" onPress={() => { tap('medium'); void activeCall()?.hangup(); }} />
          </View>
        ) : (
          <View style={{ alignItems: 'center' }}>
            <RoundBtn icon="close" label="Xir" bg="rgba(255,255,255,0.18)" onPress={() => router.back()} />
          </View>
        )}
      </View>
    </View>
  );
}

function RoundBtn({ icon, label, bg, fg = '#FFFFFF', onPress }: { icon: IconName; label: string; bg: string; fg?: string; onPress: () => void }) {
  return (
    <View style={{ alignItems: 'center', gap: 8, width: 76 }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
        style={({ pressed }) => ({ width: 66, height: 66, borderRadius: 33, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.75 : 1 })}>
        <Icon name={icon} size={28} color={fg} width={2} />
      </Pressable>
      <Text style={{ fontFamily: Fonts.bold, fontSize: 12.5, color: 'rgba(255,255,255,0.85)' }}>{label}</Text>
    </View>
  );
}
