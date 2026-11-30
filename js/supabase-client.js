/**
 * Shared Supabase browser client.
 *
 * The library is served from this site (js/vendor, see its README): no
 * script comes from another origin, so a compromised CDN can't change what
 * runs in the portal, and pages load one file instead of ten on a slow line.
 */
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { createClient } from './vendor/supabase-js-2.118.0.mjs';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    // The portal spans several pages, so the session has to survive a
    // navigation; without this every link would bounce back to sign-in.
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'fiqi-xirsi-auth',
  },
  global: { headers: { 'x-application-name': 'fiqi-xirsi-web' } },
});

/** Somali-language message for an error we can't do anything about. */
export const GENERIC_ERROR =
  'Waan ka xumahay — khalad baa dhacay. Fadlan isku day mar kale ama noo soo dir iimayl.';
