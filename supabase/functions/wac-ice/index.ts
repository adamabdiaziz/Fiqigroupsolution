/**
 * wac-ice — network servers for in-app calls.
 *
 * Phones on mobile data are usually behind carrier NAT, so a direct WebRTC
 * connection often fails. A TURN relay fixes that. Cloudflare issues
 * short-lived TURN credentials from a long-term key that must stay on the
 * server; this function asks for them on behalf of a signed-in user.
 *
 * Secrets (set in Supabase → Edge Functions → Secrets, never in the repo):
 *   CF_TURN_KEY_ID     the TURN key's ID
 *   CF_TURN_API_TOKEN  the TURN key's API token
 * Without them it returns public STUN servers only (calls then work on
 * most Wi-Fi but may fail on mobile data) and says so: { relay: false }.
 *
 * POST {} with the user's session → { iceServers: [...], relay: boolean, ttl }
 */
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { cors, reply } from '../_shared/http.ts';

const TTL = 4 * 60 * 60; // four hours: longer than any call
const STUN_ONLY = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405, origin);

  // Only signed-in people (members and staff) may ask for relay credentials.
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: who } = await sb.auth.getUser(jwt);
  if (!who?.user) return reply({ error: 'Fadlan soo gal.' }, 401, origin);

  const keyId = Deno.env.get('CF_TURN_KEY_ID');
  const token = Deno.env.get('CF_TURN_API_TOKEN');
  if (!keyId || !token) return reply({ iceServers: STUN_ONLY, relay: false, ttl: TTL }, 200, origin);

  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TTL }),
    });
    if (!r.ok) throw new Error(`cloudflare ${r.status}`);
    const body = await r.json() as { iceServers: { urls: string | string[]; username?: string; credential?: string }[] };
    // Port 53 often times out on phones and browsers; leave it out.
    const iceServers = (body.iceServers || []).map((s) => ({
      ...s,
      urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => !/:53(\?|$)/.test(u)),
    })).filter((s) => s.urls.length);
    return reply({ iceServers, relay: true, ttl: TTL }, 200, origin);
  } catch (e) {
    console.error('wac-ice', String((e as Error).message || e));
    return reply({ iceServers: STUN_ONLY, relay: false, ttl: TTL }, 200, origin);
  }
});
