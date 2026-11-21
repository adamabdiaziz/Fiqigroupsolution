import { Spectral_500Medium, Spectral_600SemiBold, useFonts } from '@expo-google-fonts/spectral';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Colors, Fonts } from '@/constants/theme';
import { SessionProvider } from '@/lib/session';
import { ToastProvider } from '@/ui/toast';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const scheme = useColorScheme();
  const t = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const [loaded, failed] = useFonts({ Spectral_500Medium, Spectral_600SemiBold });
  useEffect(() => { if (loaded || failed) SplashScreen.hideAsync().catch(() => {}); }, [loaded, failed]);
  if (!loaded && !failed) return null;

  const nav = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={{ ...nav, colors: { ...nav.colors, background: t.bg, card: t.surface, text: t.ink, border: t.line, primary: t.pri } }}>
        <SessionProvider>
          <ToastProvider>
            <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
            <Stack screenOptions={{
              headerTintColor: t.pri, headerTitleStyle: { fontFamily: Fonts.serif, color: t.ink }, headerShadowVisible: false,
              headerStyle: { backgroundColor: t.bg }, contentStyle: { backgroundColor: t.bg }, headerBackButtonDisplayMode: 'minimal',
            }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="olole/[slug]" options={{ headerShown: false }} />
              <Stack.Screen name="bixi/[slug]" options={{ presentation: 'modal', title: 'Tabaruc' }} />
              <Stack.Screen name="rasiid/[token]" options={{ title: 'Rasiid' }} />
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
