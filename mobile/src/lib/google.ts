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
 * The return link is kept away from the router by src/app/+native-intent.tsx
 * (otherwise it opens a "page not found" screen on top of the sign-in).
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

/** The app's own return link: fiqigroup://auth in builds, exp://…/--/auth in Expo Go. */
const returnLink = () => Linking.createURL('auth');

/** True for the link Google/Supabase sends back to the app (any form the router may see). */
export const isAuthReturn = (link: string) => /(^|[/:])auth\/?([?#]|$)/.test(link);

/** Reads key=value pairs from both the #fragment and the ?query of a link (no URL() — React Native's is partial). */
function linkParams(link: string): Record<string, string> {
  const out: Record<string, string> = {};
  const [beforeHash, hash = ''] = link.split('#');
  const query = beforeHash.split('?')[1] || '';
  for (const part of [hash, query]) {
    for (const kv of part.split('&')) {
      if (!kv) continue;
      const i = kv.indexOf('=');
      const k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i));
      if (!(k in out)) out[k] = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
    }
  }
  return out;
}

/** Finishes a sign-in from the return link. Null when signed in. */
export async function finishFromLink(link: string): Promise<string | null> {
  const p = linkParams(link);
  if (p.error || p.error_description) return 'Google lama gelin karin. Isku day mar kale.';
  if (p.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(p.code);
    return error ? 'Soo gelidda lama dhammaystirin. Isku day mar kale.' : null;
  }
  if (p.access_token && p.refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token: p.access_token, refresh_token: p.refresh_token });
    return error ? 'Soo gelidda lama dhammaystirin. Isku day mar kale.' : null;
  }
  return 'Soo gelidda lama dhammaystirin. Isku day mar kale.';
}

async function viaBrowser(): Promise<string | null> {
  const redirectTo = returnLink();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data?.url) return 'Google lama furi karin. Isku day mar kale.';
  // Android sometimes reports "dismiss" even though the link arrived, so
  // also listen for it directly.
  let caught = '';
  const sub = Linking.addEventListener('url', ({ url }) => { if (isAuthReturn(url)) caught = url; });
  try {
    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type !== 'success' && !caught) await new Promise((r) => setTimeout(r, 700));
    const link = res.type === 'success' ? res.url : caught;
    if (!link) return null; // closed without choosing an account
    return await finishFromLink(link);
  } finally {
    sub.remove();
  }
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
