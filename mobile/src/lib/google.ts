/**
 * "Continue with Google" in the app.
 *
 * Supabase starts the Google sign-in; it opens in a secure in-app browser
 * (expo-web-browser), and Google sends the person back to the app's own
 * link (fiqigroup://auth, or exp://…/--/auth in Expo Go). The session in
 * that link is handed to Supabase. A new Google account becomes a member,
 * exactly like an email sign-up. Returns an error message, or null.
 *
 * The app's link must be in Supabase → Authentication → URL Configuration
 * → Redirect URLs (fiqigroup://** and, for Expo Go, exp://**).
 */
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export async function signInWithGoogle(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } } });
      return error ? 'Google lama furi karin.' : null;
    }
    const redirectTo = Linking.createURL('auth');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
    });
    if (error || !data?.url) return 'Google lama furi karin. Isku day mar kale.';
    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type !== 'success') return null; // they closed it — not an error
    const url = new URL(res.url);
    const params = new URLSearchParams(url.hash.replace(/^#/, ''));
    url.searchParams.forEach((v, k) => { if (!params.has(k)) params.set(k, v); });
    const failed = params.get('error_description');
    if (failed) return /signup|not allowed/i.test(failed) ? 'Akoon cusub hadda laguma samayn karo Google.' : 'Google lama gelin karin.';
    const code = params.get('code');
    if (code) {
      const { error: e2 } = await supabase.auth.exchangeCodeForSession(code);
      return e2 ? 'Soo gelidda lama dhammaystirin.' : null;
    }
    const access = params.get('access_token');
    const refresh = params.get('refresh_token');
    if (!access || !refresh) return 'Soo gelidda lama dhammaystirin.';
    const { error: e3 } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh });
    return e3 ? 'Soo gelidda lama dhammaystirin.' : null;
  } catch {
    return 'Internetka ayaa go’ay. Isku day mar kale.';
  }
}
