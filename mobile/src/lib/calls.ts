/**
 * Calls — one-to-one (private chats and the help line) and group calls.
 *
 * The media runs through LiveKit: every call is a room "wac-<call id>", and
 * the wac-token Edge Function hands out passes only to people in the call's
 * conversation. The database row in chat_calls is the call's record:
 * ringing, answered, ended — and the line it leaves in the chat.
 *   one-to-one  starts "garaacaya" (ringing); the other side answers
 *   group       starts "socda" (in progress); members tap "Ku biir"
 *
 * LiveKit needs native code, which Expo Go and the web build don't have:
 * there callsAvailable() is false and the app explains instead of crashing.
 */
import { NativeModules, Platform } from 'react-native';

import { supabase } from './supabase';

export type Side = 'xubin' | 'shaqaale';
export type Media = 'cod' | 'muuqaal';
export type CallStatus = 'garaacaya' | 'socda' | 'dhammaaday' | 'la diiday' | 'laga waayay' | 'la joojiyay';
export type CallRow = {
  id: string; created_at: string; thread_id: string; thread_kind: string | null; is_group: boolean; started_by: string; from_side: Side;
  media: Media; status: CallStatus; answered_by: string | null; answered_at: string | null; ended_at: string | null;
};

const TERMINAL: CallStatus[] = ['dhammaaday', 'la diiday', 'laga waayay', 'la joojiyay'];
export const isOver = (s: CallStatus) => TERMINAL.includes(s);
export const RING_MS = 45_000;

/** True in builds that contain LiveKit's native code (not Expo Go, not web). */
export const callsAvailable = () =>
  Platform.OS !== 'web' && !!NativeModules.WebRTCModule && !!NativeModules.LivekitReactNativeModule;

/** Call once at startup in builds that have LiveKit. */
export function setupCalls() {
  if (!callsAvailable()) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- only when the native module exists
  const lk = require('@livekit/react-native') as typeof import('@livekit/react-native');
  lk.registerGlobals();
}

/** Start a call in a conversation. Group calls join a running one if there is one. */
export async function startCall(threadId: string, media: Media, side: Side, me: string): Promise<CallRow> {
  const { data, error } = await supabase.from('chat_calls')
    .insert({ thread_id: threadId, started_by: me, from_side: side, media }).select().single();
  if (error) {
    if (/ka socda/i.test(error.message)) {
      const running = await runningGroupCall(threadId);
      if (running) return running;
    }
    throw error;
  }
  return data as CallRow;
}

/** A group call in progress in this conversation, if any (recent, not ended). */
export async function runningGroupCall(threadId: string) {
  const since = new Date(Date.now() - 6 * 3600_000).toISOString();
  const { data } = await supabase.from('chat_calls').select('*').eq('thread_id', threadId).eq('is_group', true).eq('status', 'socda')
    .gt('created_at', since).order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data as CallRow | null;
}

/** The room pass for a call. */
export async function callToken(callId: string) {
  const { data, error } = await supabase.functions.invoke('wac-token', { body: { call_id: callId } });
  if (error) {
    let msg = '';
    try { msg = (await (error as { context?: Response }).context?.json())?.error; } catch { /* not JSON */ }
    throw new Error(msg || 'Wicitaanka lama gelin karo.');
  }
  return data as { url: string; token: string; room: string };
}

export async function answerCall(callId: string) {
  const { data } = await supabase.from('chat_calls').update({ status: 'socda' }).eq('id', callId).eq('status', 'garaacaya').select().maybeSingle();
  return data as CallRow | null;
}

/** End a call with the status that fits the moment (only while it is still open). */
export async function endCall(call: CallRow, me: string, opts: { timedOut?: boolean; declined?: boolean } = {}) {
  const status: CallStatus = call.status === 'socda' ? 'dhammaaday'
    : opts.declined ? 'la diiday'
    : call.started_by === me ? (opts.timedOut ? 'laga waayay' : 'la joojiyay') : 'la diiday';
  await supabase.from('chat_calls').update({ status }).eq('id', call.id).in('status', ['garaacaya', 'socda']);
}

export async function getCall(id: string) {
  const { data } = await supabase.from('chat_calls').select('*').eq('id', id).maybeSingle();
  return data as CallRow | null;
}

/** Follow one call (ringing → answered → ended). */
export function watchCall(id: string, cb: (row: CallRow) => void) {
  const ch = supabase.channel(`wac-w-${id}-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_calls', filter: `id=eq.${id}` }, (p) => cb(p.new as CallRow))
    .subscribe();
  return () => { void supabase.removeChannel(ch); };
}

/**
 * Ring for one-to-one calls meant for me: a private chat or my help line
 * (members), or any member's help line (staff). Group calls don't ring —
 * they show "Ku biir" in the group instead.
 */
export function watchIncoming(me: string, staff: boolean, onRing: (row: CallRow) => void) {
  const ch = supabase.channel(`wac-in-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_calls' }, (p) => {
      const row = p.new as CallRow;
      if (row.is_group || row.status !== 'garaacaya' || row.started_by === me) return;
      if (Date.now() - new Date(row.created_at).getTime() > 60_000) return;
      if (row.thread_kind === 'xubin' && staff !== (row.from_side === 'xubin')) return; // help line: the other side rings
      onRing(row);
    })
    .subscribe();
  return () => { void supabase.removeChannel(ch); };
}

/** Which side the signed-in user is on, for new calls. */
export const sideOf = (staff: boolean): Side => (staff ? 'shaqaale' : 'xubin');
