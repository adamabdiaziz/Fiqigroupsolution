/**
 * The conversation view, WhatsApp-style: a soft wallpaper, my messages in
 * light green on the right and theirs in white on the left, each with its
 * time and — for mine — one tick (sent) or two green ticks (read). Day
 * pills, call records centred, and a rounded composer with a round send
 * button that rides the keyboard.
 */
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts, MaxWidth } from '@/constants/theme';
import { callsAvailable, type Media } from '@/lib/calls';
import type { Msg } from '@/lib/chat';
import { soDate } from '@/lib/format';
import { Icon } from '@/ui/icon';
import { tap, useTheme } from '@/ui/kit';

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const MINE_BG = '#DCF5E7';
const WALL = '#F1F4F1';

/** A few calm, readable colours for names in groups (one per person, like WhatsApp). */
const NAME_COLORS = ['#06713F', '#1A6FA8', '#8A4B12', '#6A4BB8', '#A03A5A', '#2F6B6B'];
const nameColor = (id?: string | null) => NAME_COLORS[(id || '').split('').reduce((s, c) => s + c.charCodeAt(0), 0) % NAME_COLORS.length];

export function ChatView({ messages, mine, onSend, header, note, names, bottomInset = 0, disabled, readAt, colorNames, onLongPress, onName }: {
  messages: Msg[]; mine: (m: Msg) => boolean; onSend: (body: string) => Promise<void>; header?: React.ReactNode; note?: string;
  names?: (m: Msg) => string | null | undefined; bottomInset?: number; disabled?: string | null;
  /** When the other side last read the conversation — my messages up to then show two ticks. */
  readAt?: string | null;
  /** Groups: each person's name in their own colour. */
  colorNames?: boolean;
  /** Long-press a message (delete, report, reply privately). */
  onLongPress?: (m: Msg) => void;
  /** Tap a sender's name. */
  onName?: (m: Msg) => void;
}) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { const id = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60); return () => clearTimeout(id); }, [messages.length]);

  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    tap(); setBusy(true);
    try { await onSend(body); setText(''); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: WALL }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 14, gap: 2, maxWidth: MaxWidth, width: '100%', alignSelf: 'center' }} keyboardDismissMode="interactive">
        {header}
        {messages.map((m, i) => {
          const me = mine(m);
          const day = soDate(m.created_at);
          const showDay = i === 0 || soDate(messages[i - 1].created_at) !== day;
          const prev = messages[i - 1];
          const grouped = !!prev && prev.sender === m.sender && !showDay && (prev.author ?? null) === (m.author ?? null) && prev.kind !== 'wac';
          const who = !me && !grouped ? names?.(m) : null;
          const read = me && !!readAt && m.created_at <= readAt;
          return (
            <View key={m.id}>
              {showDay ? (
                <View style={{ alignSelf: 'center', marginVertical: 10, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8, backgroundColor: '#FFFFFF' }}>
                  <Text style={{ fontFamily: Fonts.bold, fontSize: 12, color: t.muted }}>{day}</Text>
                </View>
              ) : null}
              {m.kind === 'nidaam' ? (
                <View style={{ alignSelf: 'center', marginVertical: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10, backgroundColor: '#FFF8E1' }}>
                  <Text style={{ fontSize: 12.5, color: t.ink2, textAlign: 'center' }}>{m.body} · {time(m.created_at)}</Text>
                </View>
              ) : m.kind === 'wac' ? (
                <View style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 7, marginVertical: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: '#FFFFFF' }}>
                  <Icon name={/aan laga|diiday/.test(m.body) ? 'phoneOff' : m.body.includes('muuqaal') ? 'video' : 'phone'} size={15} color={/aan laga|diiday/.test(m.body) ? t.bad : t.pri2} width={2} />
                  <Text style={{ fontSize: 13, color: t.ink2 }}>{m.body} · {time(m.created_at)}</Text>
                </View>
              ) : (
                <View style={{ alignItems: me ? 'flex-end' : 'flex-start', marginTop: grouped ? 2 : 8 }}>
                  <Pressable onLongPress={onLongPress && !m.deleted_at ? () => { tap('medium'); onLongPress(m); } : undefined} delayLongPress={350}
                    style={{ maxWidth: '84%', paddingLeft: 10, paddingRight: 10, paddingTop: 6, paddingBottom: 5, borderRadius: 12,
                    borderTopRightRadius: me && !grouped ? 3 : 12, borderTopLeftRadius: !me && !grouped ? 3 : 12,
                    backgroundColor: me ? MINE_BG : '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 1, shadowOffset: { width: 0, height: 1 }, elevation: 1 }}>
                    {who ? (
                      <Text onPress={onName ? () => onName(m) : undefined} style={{ fontFamily: Fonts.heavy, fontSize: 13, color: colorNames ? nameColor(m.author) : t.pri2, marginBottom: 1 }}>{who}</Text>
                    ) : null}
                    <Text style={m.deleted_at ? { fontSize: 14.5, lineHeight: 21, color: t.muted, fontStyle: 'italic' } : { fontSize: 15.5, lineHeight: 21, color: t.ink }}>
                      {m.deleted_at ? 'Fariintan waa la tirtiray' : m.body}
                    </Text>
                    <View style={{ alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 }}>
                      <Text style={{ fontSize: 11, color: t.muted }}>{time(m.created_at)}</Text>
                      {me ? <Icon name={read ? 'ticks' : 'check'} size={15} color={read ? '#1A84D4' : t.muted} width={2} /> : null}
                    </View>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
        {note ? <Text style={{ alignSelf: 'center', textAlign: 'center', fontSize: 12.5, color: t.muted, marginTop: 14, maxWidth: 320, lineHeight: 18, backgroundColor: '#FFF8E1', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, overflow: 'hidden' }}>{note}</Text> : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 8, paddingTop: 6, paddingBottom: (bottomInset || ins.bottom) + 6, backgroundColor: WALL }}>
        {disabled ? <Text style={{ textAlign: 'center', color: t.muted, fontSize: 13.5, paddingVertical: 10 }}>{disabled}</Text> : (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, maxWidth: MaxWidth, width: '100%', alignSelf: 'center' }}>
            <TextInput value={text} onChangeText={setText} placeholder="Fariin" placeholderTextColor={t.muted} multiline maxLength={2000} accessibilityLabel="Fariin"
              style={{ flex: 1, minHeight: 46, maxHeight: 130, borderRadius: 23, backgroundColor: '#FFFFFF', color: t.ink,
                fontSize: 16, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 12 }} />
            <Pressable onPress={send} disabled={!text.trim() || busy} accessibilityRole="button" accessibilityLabel="Dir"
              style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
                backgroundColor: t.pri, opacity: !text.trim() ? 0.5 : pressed ? 0.8 : 1 })}>
              <Icon name="send" size={20} color="#FFFFFF" width={2} />
            </Pressable>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

/** The header of a conversation: avatar, name, status line, and call buttons. */
export function ChatHeader({ title, sub, avatar, onBack, onVoice, onVideo, right }: {
  title: string; sub?: string | null; avatar: React.ReactNode; onBack?: () => void; onVoice?: () => void; onVideo?: () => void; right?: React.ReactNode;
}) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: ins.top + 6, paddingBottom: 8, paddingHorizontal: 8, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: t.line, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {onBack ? (
        <Pressable onPress={() => { tap(); onBack(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Dib u noqo" style={{ padding: 6 }}>
          <Icon name="back" size={22} color={t.ink} width={2.2} />
        </Pressable>
      ) : <View style={{ width: 6 }} />}
      {avatar}
      <View style={{ flex: 1, minWidth: 0, marginLeft: 4 }}>
        <Text numberOfLines={1} style={{ fontFamily: Fonts.heavy, fontSize: 16.5, color: t.ink }}>{title}</Text>
        {sub ? <Text numberOfLines={1} style={{ fontSize: 12.5, color: t.muted }}>{sub}</Text> : null}
      </View>
      {onVideo ? (
        <Pressable onPress={() => { tap(); onVideo(); }} hitSlop={6} accessibilityRole="button" accessibilityLabel="Wicitaan muuqaal" style={({ pressed }) => ({ padding: 9, opacity: pressed ? 0.5 : 1 })}>
          <Icon name="video" size={23} color={t.pri2} width={2} />
        </Pressable>
      ) : null}
      {onVoice ? (
        <Pressable onPress={() => { tap(); onVoice(); }} hitSlop={6} accessibilityRole="button" accessibilityLabel="Wicitaan cod" style={({ pressed }) => ({ padding: 9, opacity: pressed ? 0.5 : 1 })}>
          <Icon name="phone" size={22} color={t.pri2} width={2} />
        </Pressable>
      ) : null}
      {right}
    </View>
  );
}

/** Start a call from a conversation: opens the call screen, or explains why this app can't call yet. */
export function placeCall(threadId: string, media: Media, title?: string) {
  if (!callsAvailable()) {
    Alert.alert('Wicitaan', Platform.OS === 'web'
      ? 'Wicitaannada waxaa laga sameeyaa app-ka taleefanka.'
      : 'Wicitaannadu waxay u baahan yihiin nooca cusub ee app-ka Fiqi Group (Expo Go kuma jiraan). Inta ka horreysa, qor fariin.');
    return;
  }
  router.push({ pathname: '/wac/[id]', params: { id: 'cusub', thread: threadId, media, ...(title ? { title } : {}) } });
}
