import { Spectral_400Regular, Spectral_400Regular_Italic, Spectral_500Medium, Spectral_600SemiBold, useFonts } from '@expo-google-fonts/spectral';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Colors, Fonts } from '@/constants/theme';
import { getPref } from '@/lib/prefs';
import { can, SessionProvider, useSession } from '@/lib/session';
import { ToastProvider } from '@/ui/toast';

SplashScreen.preventAutoHideAsync().catch(() => {});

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

export default function RootLayout() {
  const scheme = useColorScheme();
  const t = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const [loaded, failed] = useFonts({ Spectral_400Regular, Spectral_400Regular_Italic, Spectral_500Medium, Spectral_600SemiBold });
  useEffect(() => { if (loaded || failed) SplashScreen.hideAsync().catch(() => {}); }, [loaded, failed]);
  if (!loaded && !failed) return null;

  const nav = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={{ ...nav, colors: { ...nav.colors, background: t.bg, card: t.bg, text: t.ink, border: t.line2, primary: t.pri } }}>
        <SessionProvider>
          <ToastProvider>
            <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
            <LaunchRouter />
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
            </Stack>
          </ToastProvider>
        </SessionProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
