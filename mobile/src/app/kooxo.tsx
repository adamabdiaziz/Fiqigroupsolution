/** Browse groups: open groups anyone can join (staff also see closed ones). */
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { joinGroup, type OpenGroup, openGroups } from '@/lib/chat';
import { can, useSession } from '@/lib/session';
import { friendly } from '@/lib/supabase';
import { Button, Card, Empty, IconTile, Screen, Skeleton, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

export default function Groups() {
  const t = useTheme();
  const toast = useToast();
  const { profile } = useSession();
  const [list, setList] = useState<OpenGroup[] | null>(null);
  const load = useCallback(() => { openGroups().then(setList).catch(() => setList([])); }, []);
  useFocusEffect(load);
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Kooxaha' }} />
      {can.staff(profile) ? <Button title="Samee koox cusub" icon="plus" onPress={() => router.push('/koox/cusub')} /> : null}
      {!list ? <Skeleton h={200} /> : list.length ? list.map((g) => (
        <Card key={g.id} onPress={() => router.push({ pathname: '/koox/[id]', params: { id: g.id } })}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <IconTile icon="people" size={46} />
            <View style={{ flex: 1 }}>
              <Txt v="h3">{g.name}</Txt>
              <Text style={{ fontSize: 13, color: t.muted }}>{g.members} xubin{g.description ? ` · ${g.description}` : ''}</Text>
            </View>
            {g.joined ? <Text style={{ fontFamily: Fonts.heavy, color: t.pri2, fontSize: 13 }}>Waad ku jirtaa</Text> : (
              <Button title="Ku biir" small full={false} onPress={async () => {
                try { await joinGroup(g.id, profile!.id); toast(`Waxaad ku biirtay ${g.name}`); router.push({ pathname: '/chat/[id]', params: { id: g.id } }); }
                catch (e) { toast(friendly(e as { code?: string; message?: string }, 'Lama biiri karin.'), 'bad'); }
              }} />
            )}
          </View>
        </Card>
      )) : <Empty icon="people" title="Weli koox furan ma jirto" text="Maamulka ayaa kooxo cusub samayn doona." />}
    </Screen>
  );
}
