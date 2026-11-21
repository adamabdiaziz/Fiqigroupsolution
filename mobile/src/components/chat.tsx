/** The conversation view: grouped bubbles, day separators, and a composer that rides the keyboard. */
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxWidth, Radius } from '@/constants/theme';
import type { Msg } from '@/lib/chat';
import { soDate } from '@/lib/format';
import { Icon } from '@/ui/icon';
import { tap, useTheme } from '@/ui/kit';

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function ChatView({ messages, mine, onSend, header, note, names, bottomInset = 0, disabled }: {
  messages: Msg[]; mine: (m: Msg) => boolean; onSend: (body: string) => Promise<void>; header?: React.ReactNode; note?: string;
  names?: (m: Msg) => string | null | undefined; bottomInset?: number; disabled?: string | null;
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
    tap('medium'); setBusy(true);
    try { await onSend(body); setText(''); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 6, maxWidth: MaxWidth, width: '100%', alignSelf: 'center' }} keyboardDismissMode="interactive">
        {header}
        {messages.map((m, i) => {
          const me = mine(m);
          const day = soDate(m.created_at);
          const showDay = i === 0 || soDate(messages[i - 1].created_at) !== day;
          const prev = messages[i - 1];
          const grouped = prev && prev.sender === m.sender && !showDay && (prev.author ?? null) === (m.author ?? null);
          const who = !me && !grouped ? names?.(m) : null;
          return (
            <View key={m.id}>
              {showDay ? <Text style={{ alignSelf: 'center', fontSize: 11.5, fontWeight: '700', color: t.muted, marginVertical: 10, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, backgroundColor: t.surface3 }}>{day}</Text> : null}
              <Animated.View entering={FadeInUp.duration(220)} style={{ alignItems: me ? 'flex-end' : 'flex-start', marginTop: grouped ? 0 : 6 }}>
                {who ? <Text style={{ fontSize: 11.5, fontWeight: '700', color: t.pri, marginLeft: 12, marginBottom: 3 }}>{who}</Text> : null}
                <View style={{ maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20,
                  borderBottomRightRadius: me ? 6 : 20, borderBottomLeftRadius: me ? 20 : 6,
                  backgroundColor: me ? t.pri : t.surface, borderWidth: me ? 0 : 1, borderColor: t.line }}>
                  <Text style={{ fontSize: 15.5, lineHeight: 21, color: me ? t.onPri : t.ink }}>{m.body}</Text>
                  <Text style={{ fontSize: 10.5, marginTop: 3, alignSelf: 'flex-end', color: me ? 'rgba(255,255,255,0.7)' : t.muted }}>{time(m.created_at)}</Text>
                </View>
              </Animated.View>
            </View>
          );
        })}
        {note ? <Text style={{ alignSelf: 'center', textAlign: 'center', fontSize: 12.5, color: t.muted, marginTop: 14, maxWidth: 320, lineHeight: 18 }}>{note}</Text> : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: (bottomInset || ins.bottom) + 8, borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.bg }}>
        {disabled ? <Text style={{ textAlign: 'center', color: t.muted, fontSize: 13.5, paddingVertical: 10 }}>{disabled}</Text> : (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: MaxWidth, width: '100%', alignSelf: 'center' }}>
            <TextInput value={text} onChangeText={setText} placeholder="Qor fariin…" placeholderTextColor={t.muted} multiline maxLength={2000} accessibilityLabel="Fariin"
              style={{ flex: 1, minHeight: 46, maxHeight: 130, borderRadius: Radius.lg, borderWidth: 1, borderColor: t.line2, backgroundColor: t.surface, color: t.ink,
                fontSize: 16, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 }} />
            <Pressable onPress={send} disabled={!text.trim() || busy} accessibilityRole="button" accessibilityLabel="Dir"
              style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
                backgroundColor: text.trim() ? t.pri : t.surface3, transform: [{ scale: pressed ? 0.92 : 1 }] })}>
              <Icon name="send" size={20} color={text.trim() ? t.onPri : t.muted} width={2} />
            </Pressable>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
