/**
 * Supabase client, set up as the Expo guide recommends: sessions persist in
 * expo-sqlite's localStorage, and token refresh pauses in the background.
 */
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import { authStorage } from './storage';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: authStorage,
    storageKey: 'fiqi-group-app-auth',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** The database's own Somali messages (validation, limits) are safe to show as they are. */
export function friendly(error: { code?: string; message?: string } | null | undefined, fallback = 'Wax khaldan ayaa dhacay. Isku day mar kale.') {
  if (!error) return fallback;
  const m = error.message || '';
  if (error.code && ['22023', '54000', 'P0001', '23514'].includes(error.code)) return m;
  if (/fetch|network|Failed/i.test(m)) return 'Internetka ayaa go’ay. Hubi xiriirka oo isku day mar kale.';
  return fallback;
}
