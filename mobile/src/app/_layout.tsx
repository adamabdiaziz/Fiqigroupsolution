import { Nunito_600SemiBold, Nunito_600SemiBold_Italic, Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black, useFonts } from '@expo-google-fonts/nunito';
import { DefaultTheme, Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';

import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Colors, Fonts } from '@/constants/theme';
import { callsAvailable, setupCalls, watchIncoming } from '@/lib/calls';
import { getPref } from '@/lib/prefs';
import { can, SessionProvider, useSession } from '@/lib/session';
import { ToastProvider } from '@/ui/toast';

SplashScreen.preventAutoHideAsync().catch(() => {});
setupCalls();

/**
 * Where the app opens, once per launch:
 *   staff (signed in, verified)  → the staff workspace
 *   staff still needing the code → the code screen
 *   first launch, no account     → the short introduction
 *   everyone else                → the public app
 */
function LaunchRouter() {
  const { ready, session, profile, needsCode } = useSession();
  const segments = useSegments();
  const router = useRouter();
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    const at = segments[0] as string | undefined;
    if (at && at !== '(tabs)') return; // opened on a deep link — respect it
    if (session && needsCode) router.replace('/soo-gal');
    else if (can.staff(profile)) router.replace('/maamul');
    else if (!session && !getPref('onboarded', false)) router.push('/ku-soo-dhawoow');
  }, [ready, session, profile, needsCode, segments, router]);
  return null;
}

/** Rings: when a call for me starts anywhere, open the call screen (only in builds that can take calls). */
function IncomingCalls() {
  const { session, profile, needsCode } = useSession();
  const router = useRouter();
  const segments = useSegments();
  const onCall = useRef(false);
  const here = (segments[0] as string | undefined) === 'wac';
  useEffect(() => { onCall.current = here; }, [here]);
  useEffect(() => {
    if (!session || !profile || needsCode || !callsAvailable()) return;
    return watchIncoming(profile.id, can.staff(profile), (row) => {
      if (onCall.current) return; // already on a call: the other side sees it as unanswered
      router.push({ pathname: '/wac/[id]', params: { id: row.id, incoming: '1' } });
    });
  }, [session, profile, needsCode, router]);
  return null;
}

export default function RootLayout() {
  const t = Colors.light;
  const [loaded, failed] = useFonts({ Nunito_600SemiBold, Nunito_600SemiBold_Italic, Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black });
  useEffect(() => { if (loaded || failed) SplashScreen.hideAsync().catch(() => {}); }, [loaded, failed]);
  if (!loaded && !failed) return null;

  const nav = DefaultTheme;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={{ ...nav, colors: { ...nav.colors, background: t.bg, card: t.bg, text: t.ink, border: t.line2, primary: t.pri } }}>
        <SessionProvider>
          <ToastProvider>
            <StatusBar style="dark" />
            <LaunchRouter />
            <IncomingCalls />
            <Stack screenOptions={{
              headerTintColor: t.ink, headerTitleStyle: { fontFamily: Fonts.serifMed, color: t.ink }, headerShadowVisible: false,
              headerStyle: { backgroundColor: t.bg }, contentStyle: { backgroundColor: t.bg }, headerBackButtonDisplayMode: 'minimal',
            }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="maamul" options={{ headerShown: false, animation: 'fade' }} />
              <Stack.Screen name="ku-soo-dhawoow" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
              <Stack.Screen name="soo-gal" options={{ title: 'Soo gal', presentation: 'modal' }} />
              <Stack.Screen name="olole/[slug]" options={{ headerShown: false }} />
              <Stack.Screen name="bixi/[slug]" options={{ presentation: 'modal', title: 'Tabaruc' }} />
              <Stack.Screen name="rasiid/[token]" options={{ title: 'Rasiid' }} />
              <Stack.Screen name="caawimaad" options={{ title: 'Codso caawimaad' }} />
              <Stack.Screen name="zakat" options={{ title: 'Xisaabiyaha zakada' }} />
              <Stack.Screen name="mutadawac" options={{ title: 'Noqo mutadawac' }} />
              <Stack.Screen name="portal/codsi/[id]" options={{ title: 'Codsi' }} />
              <Stack.Screen name="portal/kharash/[id]" options={{ presentation: 'modal', title: 'Go’aanka kharashka' }} />
              <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
              <Stack.Screen name="koox/[id]" options={{ title: 'Kooxda' }} />
              <Stack.Screen name="koox/cusub" options={{ title: 'Koox cusub', presentation: 'modal' }} />
              <Stack.Screen name="kooxo" options={{ title: 'Kooxaha' }} />
              <Stack.Screen name="wac/[id]" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
            </Stack>
          </ToastProvider>
        </SessionProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
