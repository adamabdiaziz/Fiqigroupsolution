/**
 * wac-token — a pass into a call's LiveKit room.
 *
 * Every call (one-to-one, help line or group) is a LiveKit room named
 * "wac-<call id>". A signed-in user asks for a token with the call id; the
 * database (RLS) decides whether they can see that call — only people in
 * the conversation can. The token is signed here with the LiveKit API
 * secret, which never leaves the server.
 *
 * Secrets (Supabase → Edge Functions → Secrets, never in the repo):
 *   LIVEKIT_URL         wss://<project>.livekit.cloud
 *   LIVEKIT_API_KEY     the project's API key
 *   LIVEKIT_API_SECRET  its secret
 *
 * POST { call_id } with the user's session → { url, token, room }
 */
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { cors, reply } from '../_shared/http.ts';

const TTL = 6 * 60 * 60; // a pass lasts six hours

const b64url = (data: Uint8Array | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
};

async function sign(payload: Record<string, unknown>, secret: string) {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64url(sig)}`;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405, origin);

  const url = Deno.env.get('LIVEKIT_URL');
  const key = Deno.env.get('LIVEKIT_API_KEY');
  const secret = Deno.env.get('LIVEKIT_API_SECRET');
  if (!url || !key || !secret) return reply({ error: 'Wicitaannada weli lama dejin (LiveKit).' }, 503, origin);

  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  // Act as the user, so RLS decides what they may see.
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
  const { data: who } = await sb.auth.getUser(jwt);
  if (!who?.user) return reply({ error: 'Fadlan soo gal.' }, 401, origin);

  let body: { call_id?: string };
  try { body = await req.json(); } catch { return reply({ error: 'Codsi khaldan.' }, 400, origin); }
  if (!body.call_id || !/^[0-9a-f-]{36}$/i.test(body.call_id)) return reply({ error: 'Wicitaan aan la aqoon.' }, 400, origin);

  const { data: call } = await sb.from('chat_calls').select('id, status, media').eq('id', body.call_id).maybeSingle();
  if (!call) return reply({ error: 'Wicitaankan lama helin.' }, 404, origin);
  if (!['garaacaya', 'socda'].includes(call.status)) return reply({ error: 'Wicitaankan wuu dhammaaday.' }, 410, origin);

  const { data: me } = await sb.from('profiles').select('full_name, is_active').eq('id', who.user.id).maybeSingle();
  if (!me?.is_active) return reply({ error: 'Akoonkaaga waa la joojiyay.' }, 403, origin);

  const room = `wac-${call.id}`;
  const now = Math.floor(Date.now() / 1000);
  const token = await sign({
    iss: key, sub: who.user.id, name: me.full_name, nbf: now - 10, exp: now + TTL,
    video: { room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true },
  }, secret);
  return reply({ url, token, room }, 200, origin);
});
