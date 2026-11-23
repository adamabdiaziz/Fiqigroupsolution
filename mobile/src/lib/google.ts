/**
 * "Continue with Google" in the app.
 *
 * App builds: the phone's own Google account picker (native sign-in) — no
 * browser. Google returns an ID token for our Web client, and Supabase
 * signs the person in with it (signInWithIdToken). New Google accounts
 * become members, exactly like an email sign-up.
 *
 * Expo Go can't contain that native code, so there it falls back to a
 * secure in-app browser that returns to the app (fiqigroup:// or exp://).
 *
 * Google Cloud needs an *Android* OAuth client for package org.fiqigroup.app
 * with the build's SHA-1 fingerprint, or Google answers "DEVELOPER_ERROR".
 * Returns an error message, or null (also when the person cancels).
 */
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform, TurboModuleRegistry } from 'react-native';

import { GOOGLE_WEB_CLIENT_ID } from './config';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

/** True in builds that contain the native Google sign-in module (not Expo Go, not web). */
export const nativeGoogle = () => Platform.OS !== 'web' && !!TurboModuleRegistry.get('RNGoogleSignin');

let configured = false;

async function viaNative(): Promise<string | null> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- only in builds that have the module
  const g = require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
  if (!configured) { g.GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID }); configured = true; }
  try {
    await g.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await g.GoogleSignin.signIn();
    if (!g.isSuccessResponse(res)) return null; // cancelled
    const token = res.data.idToken;
    if (!token) return 'Google wax aqoonsi ah ma soo celin. Isku day mar kale.';
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token });
    return error ? 'Soo gelidda lama dhammaystirin. Isku day mar kale.' : null;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === g.statusCodes.SIGN_IN_CANCELLED || code === g.statusCodes.IN_PROGRESS) return null;
    if (code === g.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) return 'Google Play Services ma shaqaynayo taleefankan.';
    if (/DEVELOPER_ERROR|10\b/.test(String((e as Error).message || code))) return 'Google weli looma diyaarin app-kan (Android client ID). Isticmaal iimaylka hadda.';
    return 'Google lama gelin karin. Isku day mar kale.';
  }
}

async function viaBrowser(): Promise<string | null> {
  const redirectTo = Linking.createURL('auth');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data?.url) return 'Google lama furi karin. Isku day mar kale.';
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return null;
  const url = new URL(res.url);
  const params = new URLSearchParams(url.hash.replace(/^#/, ''));
  url.searchParams.forEach((v, k) => { if (!params.has(k)) params.set(k, v); });
  if (params.get('error_description')) return 'Google lama gelin karin.';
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
}

export async function signInWithGoogle(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } } });
      return error ? 'Google lama furi karin.' : null;
    }
    return nativeGoogle() ? await viaNative() : await viaBrowser();
  } catch {
    return 'Internetka ayaa go’ay. Isku day mar kale.';
  }
}
