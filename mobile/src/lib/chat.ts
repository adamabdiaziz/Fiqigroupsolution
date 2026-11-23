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

export type Msg = {
  id: number; created_at: string; sender: 'dadweyne' | 'shaqaale' | 'xubin'; body: string; kind?: 'qoraal' | 'wac' | 'nidaam';
  author_name?: string | null; author?: string | null; deleted_at?: string | null; thread_id?: string;
};
export type Kind = 'dadweyne' | 'koox' | 'xubin' | 'bulsho' | 'gaar';
export type Thread = {
  id: string; created_at: string; kind: Kind; name: string | null; phone: string | null; status: 'furan' | 'xiran';
  member_id?: string | null; member_read_at?: string | null; staff_read_at?: string | null; unread_member?: number;
  description?: string | null; is_open?: boolean; is_default?: boolean; admins_only?: boolean;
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
  await supabase.rpc('chat_seen', { p_thread: threadId });
}

/** Calls `onChange` whenever a message or thread changes; returns the unsubscribe. */
export function subscribeChat(onChange: (table: 'chat_messages' | 'chat_threads', row: Record<string, unknown>) => void) {
  const ch = supabase.channel(`chat-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, (p) => onChange('chat_messages', p.new as Record<string, unknown>))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_threads' }, (p) => onChange('chat_threads', p.new as Record<string, unknown>))
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}

/* ------------------------------------------------------------ members */
/** The signed-in member's conversation with the team (created on first use). */
export async function myThreadId() {
  const { data, error } = await supabase.rpc('chat_my_thread');
  if (error) throw error;
  return data as string;
}
export async function sendMember(threadId: string, body: string, author: string) {
  const { error } = await supabase.from('chat_messages').insert({ thread_id: threadId, sender: 'xubin', body, author });
  if (error) throw error;
}

/** Live changes to one thread: new messages and thread updates (read receipts). */
export function subscribeThread(threadId: string, onMsg: (m: Msg) => void, onThread: (t: Thread) => void) {
  const ch = supabase.channel(`thread-${threadId}-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `thread_id=eq.${threadId}` }, (p) => onMsg(p.new as Msg))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_threads', filter: `id=eq.${threadId}` }, (p) => onThread(p.new as Thread))
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}

/* ------------------------------------------------- groups and private chats */
/** One row of the chat list (groups, private chats and the help line). */
export type ChatItem = {
  id: string; kind: Kind; name: string | null; description: string | null; last_message_at: string; last_preview: string | null; last_from: string | null;
  unread: number; other_id: string | null; other_name: string | null; members: number; is_open: boolean; admins_only: boolean; my_role: string | null; joined: boolean;
};
export type Person = { user_id: string; full_name: string; role: 'xubin' | 'maamule'; is_staff: boolean; joined_at: string };
export type OpenGroup = { id: string; name: string; description: string | null; members: number; joined: boolean };

export const chatTitle = (c: Pick<ChatItem, 'kind' | 'name' | 'other_name'>, staff = false) =>
  c.kind === 'gaar' ? c.other_name || 'Qof' : c.kind === 'xubin' && !staff ? 'Kooxda Fiqi Group' : c.name || 'Wada-hadal';

export async function myChats() {
  const { data, error } = await supabase.rpc('chat_my_list');
  if (error) throw error;
  return (data || []) as ChatItem[];
}
export async function openGroups() {
  const { data, error } = await supabase.rpc('chat_open_groups');
  if (error) throw error;
  return (data || []) as OpenGroup[];
}
export async function people(threadId: string) {
  const { data, error } = await supabase.rpc('chat_people', { p_thread: threadId });
  if (error) throw error;
  return (data || []) as Person[];
}
export async function joinGroup(threadId: string, me: string) {
  const { error } = await supabase.from('chat_members').insert({ thread_id: threadId, user_id: me });
  if (error) throw error;
}
export async function leaveGroup(threadId: string, userId: string) {
  const { error } = await supabase.from('chat_members').delete().eq('thread_id', threadId).eq('user_id', userId);
  if (error) throw error;
}
export async function setGroupRole(threadId: string, userId: string, role: 'xubin' | 'maamule') {
  const { error } = await supabase.from('chat_members').update({ role }).eq('thread_id', threadId).eq('user_id', userId);
  if (error) throw error;
}
export async function addToGroup(threadId: string, userId: string) {
  const { error } = await supabase.from('chat_members').insert({ thread_id: threadId, user_id: userId });
  if (error) throw error;
}
export async function openDM(otherId: string) {
  const { data, error } = await supabase.rpc('chat_open_dm', { p_other: otherId });
  if (error) throw error;
  return data as string;
}
export async function createGroup(name: string, description: string, isOpen: boolean, adminsOnly: boolean) {
  const { data, error } = await supabase.rpc('chat_create_group', { p_name: name, p_description: description, p_is_open: isOpen, p_admins_only: adminsOnly });
  if (error) throw error;
  return data as string;
}
export async function updateGroup(threadId: string, patch: { name?: string; description?: string | null; is_open?: boolean; admins_only?: boolean }) {
  const { error } = await supabase.from('chat_threads').update(patch).eq('id', threadId);
  if (error) throw error;
}
/** Any signed-in person writes; the sender label follows their role. */
export async function sendMessage(threadId: string, body: string, me: string, staff: boolean) {
  const { error } = await supabase.from('chat_messages').insert({ thread_id: threadId, sender: staff ? 'shaqaale' : 'xubin', body, author: me });
  if (error) throw error;
}
export async function deleteMessage(id: number) {
  const { error } = await supabase.from('chat_messages').update({ deleted_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}
export async function reportMessage(id: number, reason: string) {
  const { error } = await supabase.rpc('chat_report', { p_message: id, p_reason: reason });
  if (error) throw error;
}
export async function setBlocked(userId: string, on: boolean) {
  const { error } = await supabase.rpc('chat_block', { p_user: userId, p_on: on });
  if (error) throw error;
}
export async function myBlocks() {
  const { data } = await supabase.from('chat_blocks').select('blocked');
  return new Set(((data || []) as { blocked: string }[]).map((x) => x.blocked));
}

/** Staff: reports to review. */
export type Report = { id: number; created_at: string; reporter: string | null; thread_id: string | null; message_id: number | null; reported_user: string | null; reason: string | null; body_snapshot: string | null; thread_kind: string | null; status: 'cusub' | 'la eegay' };
export async function reports() {
  const { data, error } = await supabase.from('chat_reports').select('*').order('created_at', { ascending: false }).limit(100);
  if (error) throw error;
  return (data || []) as Report[];
}
export async function removeReported(reportId: number) {
  const { error } = await supabase.rpc('chat_moderate_delete', { p_report: reportId });
  if (error) throw error;
}
export async function dismissReport(reportId: number, me: string) {
  const { error } = await supabase.from('chat_reports').update({ status: 'la eegay', handled_by: me, handled_at: new Date().toISOString() }).eq('id', reportId);
  if (error) throw error;
}

/** Calls whenever anything in my conversations changes (the list refreshes itself). */
export function subscribeMyChats(onChange: () => void) {
  const ch = supabase.channel(`mychats-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, () => onChange())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_members' }, () => onChange())
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}
