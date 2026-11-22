/** The staff workspace — only for active maamule / xisaabiye / guddi accounts (checked again by the database). */
import { Redirect, Stack } from 'expo-router';

import { Fonts } from '@/constants/theme';
import { DeskProvider } from '@/lib/desk';
import { can, useSession } from '@/lib/session';
import { useTheme } from '@/ui/kit';

export default function StaffLayout() {
  const t = useTheme();
  const { ready, session, needsCode, profile } = useSession();
  if (!ready) return null;
  if (!session || needsCode || !can.staff(profile)) return <Redirect href="/soo-gal" />;
  return (
    <DeskProvider>
      <Stack screenOptions={{ headerTintColor: t.ink, headerTitleStyle: { fontFamily: Fonts.serifMed, color: t.ink }, headerShadowVisible: false,
        headerStyle: { backgroundColor: t.bg }, contentStyle: { backgroundColor: t.bg }, headerBackButtonDisplayMode: 'minimal' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="thread/[id]" options={{ title: 'Wada-hadal' }} />
      </Stack>
    </DeskProvider>
  );
}
