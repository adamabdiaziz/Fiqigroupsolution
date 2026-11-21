/**
 * Wada-hadal (chat).
 *
 * Public side: no account. chat_start returns a random key that only this
 * phone keeps; chat_send / chat_read prove the conversation with it. The
 * screen polls while it is open.
 * Staff side: direct table access under RLS, with Supabase Realtime for
 * instant updates.
 */
import { getPref, setPref } from './prefs';
import { supabase } from './supabase';

export type Msg = { id: number; created_at: string; sender: 'dadweyne' | 'shaqaale'; body: string; author_name?: string | null; author?: string | null };
export type Thread = {
  id: string; created_at: string; kind: 'dadweyne' | 'koox'; name: string | null; phone: string | null; status: 'furan' | 'xiran';
  last_message_at: string; last_preview: string | null; last_from: string | null; unread_staff: number; unread_public: number; assigned_to: string | null;
};

/* ------------------------------------------------------------- public */
type MyChat = { token: string; thread_id: string; name: string };
export const myChat = () => getPref<MyChat | null>('chat', null);
export const forgetChat = () => { setPref('chat', null); setPref('chat-seen', 0); };
/** The newest message id this phone has shown, for the unread badge. */
export const chatSeen = { get: () => getPref<number>('chat-seen', 0), set: (id: number) => setPref('chat-seen', id) };

export async function startChat(name: string, phone: string, body: string) {
  const { data, error } = await supabase.rpc('chat_start', { p_name: name, p_phone: phone, p_body: body });
  if (error) throw error;
  const r = data as { thread_id: string; token: string };
  setPref('chat', { token: r.token, thread_id: r.thread_id, name });
  return r;
}
export async function sendPublic(token: string, body: string) {
  const { error } = await supabase.rpc('chat_send', { p_token: token, p_body: body });
  if (error) throw error;
}
export async function readPublic(token: string, after = 0) {
  const { data, error } = await supabase.rpc('chat_read', { p_token: token, p_after: after });
  if (error) throw error;
  return (data || []) as (Msg & { thread_status: string })[];
}

/* -------------------------------------------------------------- staff */
export async function listThreads() {
  const { data, error } = await supabase.from('chat_threads').select('*').order('last_message_at', { ascending: false }).limit(200);
  if (error) throw error;
  return (data || []) as Thread[];
}
export async function threadMessages(id: string) {
  const [t, m] = await Promise.all([
    supabase.from('chat_threads').select('*').eq('id', id).maybeSingle(),
    supabase.from('chat_messages').select('*').eq('thread_id', id).order('id', { ascending: true }).limit(500),
  ]);
  if (t.error) throw t.error;
  return { thread: t.data as Thread | null, messages: (m.data || []) as Msg[] };
}
export async function sendStaff(threadId: string, body: string, author: string) {
  const { error } = await supabase.from('chat_messages').insert({ thread_id: threadId, sender: 'shaqaale', body, author });
  if (error) throw error;
}
export async function markRead(threadId: string) {
  await supabase.from('chat_threads').update({ unread_staff: 0 }).eq('id', threadId).gt('unread_staff', 0);
}

/** Calls `onChange` whenever a message or thread changes; returns the unsubscribe. */
export function subscribeChat(onChange: (table: 'chat_messages' | 'chat_threads', row: Record<string, unknown>) => void) {
  const ch = supabase.channel(`chat-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, (p) => onChange('chat_messages', p.new as Record<string, unknown>))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_threads' }, (p) => onChange('chat_threads', p.new as Record<string, unknown>))
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}
