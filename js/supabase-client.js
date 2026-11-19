/**
 * Shared Supabase browser client.
 *
 * Imported as an ES module from a CDN so the site stays a plain static bundle
 * with no build step. The version is pinned in js/config.js.
 */
import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_JS_VERSION } from './config.js';

const { createClient } = await import(
  `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@${SUPABASE_JS_VERSION}/+esm`
);

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
  global: { headers: { 'x-application-name': 'fiqi-xirsi-web' } },
});

/** Somali-language message for an error we can't do anything about. */
export const GENERIC_ERROR =
  'Waan ka xumahay — khalad baa dhacay. Fadlan isku day mar kale ama noo soo dir iimayl.';
