/**
 * In-app voice and video calls between a member and the Fiqi team (WebRTC).
 *
 * Signalling goes through the database (RLS keeps it to the two sides):
 *   chat_calls     one row per call — offer, answer, status
 *   chat_call_ice  network candidates from each side
 * Both sides follow them with Supabase Realtime. Relay (TURN) credentials
 * come from the wac-ice Edge Function, so calls also connect on mobile data.
 *
 * A member's call rings every staff member who has the app open; the first
 * to answer takes it. react-native-webrtc is only loaded when its native
 * module is in this build — Expo Go doesn't have it, so there calls are
 * simply reported as unavailable instead of crashing.
 */
import { NativeModules, Platform } from 'react-native';
import type { MediaStream as RNMediaStream } from 'react-native-webrtc';

import { supabase } from './supabase';

export type Side = 'xubin' | 'shaqaale';
export type Media = 'cod' | 'muuqaal';
export type CallStatus = 'garaacaya' | 'socda' | 'dhammaaday' | 'la diiday' | 'laga waayay' | 'la joojiyay';
export type CallRow = {
  id: string; created_at: string; thread_id: string; started_by: string; from_side: Side; media: Media; status: CallStatus;
  answered_by: string | null; offer: { type: string; sdp: string } | null; answer: { type: string; sdp: string } | null;
  answered_at: string | null; ended_at: string | null;
};
export type Phase = 'diyaarin' | 'garaacaya' | 'xiriirinaya' | 'socda' | 'dhammaaday';
export type CallState = {
  call: CallRow | null; media: Media; side: Side; phase: Phase; local: RNMediaStream | null; remote: RNMediaStream | null;
  muted: boolean; camOff: boolean; relay: boolean; since: number | null; reason: string | null;
};

const TERMINAL: CallStatus[] = ['dhammaaday', 'la diiday', 'laga waayay', 'la joojiyay'];
export const isOver = (s: CallStatus) => TERMINAL.includes(s);
const RING_MS = 45_000;

/** True when this app build can place calls (a development/production build, not Expo Go or web). */
export const callsAvailable = () => Platform.OS !== 'web' && !!NativeModules.WebRTCModule;

// eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the native module exists
const rtc = () => require('react-native-webrtc') as typeof import('react-native-webrtc');

/** The slice of RTCPeerConnection used here, with loosely typed events. */
type Ev = { candidate?: { toJSON: () => object } | null; streams?: RNMediaStream[] };
type PC = {
  addTrack: (t: unknown, s: unknown) => void;
  addEventListener: (type: string, cb: (e: Ev) => void) => void;
  createOffer: (o?: object) => Promise<{ type: string; sdp: string }>;
  createAnswer: () => Promise<{ type: string; sdp: string }>;
  setLocalDescription: (d: unknown) => Promise<void>;
  setRemoteDescription: (d: unknown) => Promise<void>;
  addIceCandidate: (c: unknown) => Promise<void>;
  close: () => void;
  connectionState: string;
};

async function iceServers(): Promise<{ iceServers: object[]; relay: boolean }> {
  try {
    const { data } = await supabase.functions.invoke('wac-ice', { body: {} });
    if (data?.iceServers) return { iceServers: data.iceServers, relay: !!data.relay };
  } catch { /* fall back to STUN */ }
  return { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }], relay: false };
}

const REASON: Record<CallStatus, string> = {
  garaacaya: '', socda: '', dhammaaday: 'Wicitaanku wuu dhammaaday', 'la diiday': 'Wicitaanka waa la diiday',
  'laga waayay': 'Lagama jawaabin', 'la joojiyay': 'Wicitaanka waa la joojiyay',
};

let active: Session | null = null;
export const activeCall = () => active;

class Session {
  state: CallState;
  private pc: PC | null = null;
  private me: string;
  private pending: object[] = [];
  private outbox: object[] = [];
  private seen = new Set<number>();
  private remoteSet = false;
  private chan: ReturnType<typeof supabase.channel> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<(s: CallState) => void>();

  constructor(side: Side, media: Media, me: string) {
    this.me = me;
    this.state = { call: null, media, side, phase: 'diyaarin', local: null, remote: null, muted: false, camOff: false, relay: false, since: null, reason: null };
  }

  subscribe(fn: (s: CallState) => void) { this.listeners.add(fn); fn(this.state); return () => { this.listeners.delete(fn); }; }
  private emit(patch: Partial<CallState>) { this.state = { ...this.state, ...patch }; this.listeners.forEach((l) => l(this.state)); }

  private async setup() {
    const { RTCPeerConnection, mediaDevices } = rtc();
    const ice = await iceServers();
    const pc = new RTCPeerConnection({ iceServers: ice.iceServers } as never) as unknown as PC;
    this.pc = pc;
    const video = this.state.media === 'muuqaal';
    const stream = await mediaDevices.getUserMedia({ audio: true, video: video ? { facingMode: 'user', width: 640, height: 480, frameRate: 24 } : false });
    stream.getTracks().forEach((tr) => pc.addTrack(tr, stream));
    pc.addEventListener('icecandidate', (e) => { if (e.candidate) this.sendIce(e.candidate.toJSON()); });
    pc.addEventListener('track', (e) => { const s = e.streams?.[0]; if (s) this.emit({ remote: s }); });
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'connected' && this.state.phase !== 'socda') this.emit({ phase: 'socda', since: this.state.since ?? Date.now() });
      if (pc.connectionState === 'failed') this.hangup('Xiriirka wuu go’ay.');
    });
    this.emit({ local: stream, relay: ice.relay });
  }

  private listen(id: string) {
    this.chan = supabase.channel(`wac-${id}-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_calls', filter: `id=eq.${id}` }, (p) => { void this.onCall(p.new as CallRow); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_call_ice', filter: `call_id=eq.${id}` }, (p) => { void this.onIce(p.new as { id: number; from_side: Side; candidate: object }); })
      .subscribe((st) => { if (st === 'SUBSCRIBED') void this.catchUp(id); });
  }

  /** Anything that happened before the live subscription was ready. */
  private async catchUp(id: string) {
    const [{ data: call }, { data: ice }] = await Promise.all([
      supabase.from('chat_calls').select('*').eq('id', id).maybeSingle(),
      supabase.from('chat_call_ice').select('id, from_side, candidate').eq('call_id', id).order('id'),
    ]);
    if (call) await this.onCall(call as CallRow);
    for (const c of ice || []) await this.onIce(c as { id: number; from_side: Side; candidate: object });
  }

  private async onCall(row: CallRow) {
    this.emit({ call: row });
    if (isOver(row.status)) { this.finish(REASON[row.status]); return; }
    // The caller receives the answer.
    if (row.from_side === this.state.side && row.answer && !this.remoteSet && this.pc) {
      if (this.timer) clearTimeout(this.timer);
      const { RTCSessionDescription } = rtc();
      await this.pc.setRemoteDescription(new RTCSessionDescription(row.answer as never));
      this.remoteSet = true;
      await this.drain();
      if (this.state.phase === 'garaacaya') this.emit({ phase: 'xiriirinaya' });
    }
  }

  private async onIce(row: { id: number; from_side: Side; candidate: object }) {
    if (row.from_side === this.state.side || this.seen.has(row.id)) return;
    this.seen.add(row.id);
    if (!this.remoteSet || !this.pc) { this.pending.push(row.candidate); return; }
    const { RTCIceCandidate } = rtc();
    try { await this.pc.addIceCandidate(new RTCIceCandidate(row.candidate as never)); } catch { /* stale candidate */ }
  }

  private async drain() {
    const { RTCIceCandidate } = rtc();
    const list = this.pending.splice(0);
    for (const c of list) { try { await this.pc?.addIceCandidate(new RTCIceCandidate(c as never)); } catch { /* stale */ } }
  }

  private sendIce(c: object) {
    const id = this.state.call?.id;
    if (!id) { this.outbox.push(c); return; }
    void supabase.from('chat_call_ice').insert({ call_id: id, from_side: this.state.side, candidate: c });
  }
  private flush() { const l = this.outbox.splice(0); l.forEach((c) => this.sendIce(c)); }

  /** Caller: create the offer and ring the other side. */
  async start(threadId: string) {
    await this.setup();
    const offer = await this.pc!.createOffer({});
    await this.pc!.setLocalDescription(offer);
    const { data, error } = await supabase.from('chat_calls')
      .insert({ thread_id: threadId, started_by: this.me, from_side: this.state.side, media: this.state.media, offer: { type: offer.type, sdp: offer.sdp } })
      .select().single();
    if (error) throw error;
    this.emit({ call: data as CallRow, phase: 'garaacaya' });
    this.flush();
    this.listen((data as CallRow).id);
    this.timer = setTimeout(() => { if (this.state.call?.status === 'garaacaya') void this.hangup(undefined, true); }, RING_MS);
  }

  /** Callee: accept an incoming call. Returns false if someone else answered first. */
  async answer(call: CallRow) {
    this.emit({ call, phase: 'xiriirinaya' });
    await this.setup();
    const { RTCSessionDescription } = rtc();
    await this.pc!.setRemoteDescription(new RTCSessionDescription(call.offer as never));
    this.remoteSet = true;
    const ans = await this.pc!.createAnswer();
    await this.pc!.setLocalDescription(ans);
    const { data, error } = await supabase.from('chat_calls')
      .update({ status: 'socda', answer: { type: ans.type, sdp: ans.sdp }, answered_by: this.me })
      .eq('id', call.id).eq('status', 'garaacaya').select().maybeSingle();
    if (error) throw error;
    if (!data) { this.finish('Qof kale ayaa qaatay, ama wicitaanku wuu dhammaaday.'); return false; }
    this.emit({ call: data as CallRow });
    this.flush();
    this.listen(call.id);
    return true;
  }

  /** End the call from this side, with the right status for the moment. */
  async hangup(reason?: string, timedOut = false) {
    const c = this.state.call;
    if (c && !isOver(c.status)) {
      const iCalled = c.from_side === this.state.side;
      const status: CallStatus = c.status === 'socda' ? 'dhammaaday' : iCalled ? (timedOut ? 'laga waayay' : 'la joojiyay') : 'la diiday';
      await supabase.from('chat_calls').update({ status }).eq('id', c.id).in('status', ['garaacaya', 'socda']);
      this.finish(reason || REASON[status]);
    } else this.finish(reason || null);
  }

  private finish(reason: string | null) {
    if (this.timer) clearTimeout(this.timer);
    this.state.local?.getTracks().forEach((tr) => tr.stop());
    try { this.pc?.close(); } catch { /* already closed */ }
    this.pc = null;
    if (this.chan) { void supabase.removeChannel(this.chan); this.chan = null; }
    this.emit({ phase: 'dhammaaday', reason, remote: null });
    if (active === this) active = null;
  }

  toggleMute() {
    const muted = !this.state.muted;
    this.state.local?.getAudioTracks().forEach((tr) => { tr.enabled = !muted; });
    this.emit({ muted });
  }
  toggleCamera() {
    const camOff = !this.state.camOff;
    this.state.local?.getVideoTracks().forEach((tr) => { tr.enabled = !camOff; });
    this.emit({ camOff });
  }
  flipCamera() {
    this.state.local?.getVideoTracks().forEach((tr) => { (tr as unknown as { _switchCamera?: () => void })._switchCamera?.(); });
  }
}

export async function startCall(threadId: string, media: Media, side: Side, me: string) {
  if (active) await active.hangup();
  const s = new Session(side, media, me);
  active = s;
  try { await s.start(threadId); } catch (e) { await s.hangup(friendlyCallError(e)); }
  return s;
}

export async function answerCall(call: CallRow, side: Side, me: string) {
  if (active) await active.hangup();
  const s = new Session(side, call.media, me);
  active = s;
  try { await s.answer(call); } catch (e) { await s.hangup(friendlyCallError(e)); }
  return s;
}

/** Decline a call that rings this member (staff just dismiss: another colleague may answer). */
export async function declineCall(call: CallRow) {
  await supabase.from('chat_calls').update({ status: 'la diiday' }).eq('id', call.id).eq('status', 'garaacaya');
}

function friendlyCallError(e: unknown) {
  const m = String((e as Error)?.message || e || '').toLowerCase();
  if (m.includes('permission') || m.includes('notallowed')) return 'Fadlan u ogolow makarafoonka (iyo kamaradda) Settings-ka taleefanka.';
  if (m.includes('network') || m.includes('fetch')) return 'Internetka ayaa go’ay.';
  return 'Wicitaanka lama bilaabi karin.';
}

/** Fetch one call (for the incoming screen). */
export async function getCall(id: string) {
  const { data } = await supabase.from('chat_calls').select('*').eq('id', id).maybeSingle();
  return data as CallRow | null;
}

/** Follow one call's status (incoming screen: close if it ends or a colleague answers). */
export function watchCall(id: string, cb: (row: CallRow) => void) {
  const ch = supabase.channel(`wac-w-${id}-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_calls', filter: `id=eq.${id}` }, (p) => cb(p.new as CallRow))
    .subscribe();
  return () => { void supabase.removeChannel(ch); };
}

/** Ring when a call for this side starts (RLS limits what each person sees). */
export function watchIncoming(side: Side, onRing: (row: CallRow) => void) {
  const ch = supabase.channel(`wac-in-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_calls' }, (p) => {
      const row = p.new as CallRow;
      if (row.status === 'garaacaya' && row.from_side !== side && Date.now() - new Date(row.created_at).getTime() < 60_000) onRing(row);
    })
    .subscribe();
  return () => { void supabase.removeChannel(ch); };
}
