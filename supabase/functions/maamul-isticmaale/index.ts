/**
 * maamul-isticmaale — account administration for the Fiqi Group portal.
 *
 * Why this exists: the project sends no email (no SMTP is configured), so
 * Supabase cannot deliver invite or password-reset messages to anyone outside
 * the project team. Instead an administrator asks this function for a
 * one-time link and sends it to the person directly, usually by WhatsApp.
 *
 * The service-role key is injected by Supabase into this function's
 * environment. It never reaches the browser and is not stored in the repo.
 *
 * Actions (POST JSON, caller must be an active 'maamule'):
 *   { action: 'invite', email, full_name, role, redirect_to }
 *       -> creates the account (or reuses it) with the role, returns a link
 *          that lets the person set their own password.
 *   { action: 'reset_link', user_id, redirect_to }
 *       -> returns a one-time link to choose a new password.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

const ROLES = ['maamule', 'xisaabiye', 'guddi', 'xubin'];

// Only these sites may call the function from a browser.
const ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://fiqigroup2026-dev.github.io',
  'https://fiqigroup.vercel.app',
];

function cors(origin: string | null) {
  const allow = origin && ORIGINS.includes(origin) ? origin : ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function reply(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json' },
  });
}

/** Redirects may only point back to an allowed site, never elsewhere. */
function safeRedirect(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  try {
    const u = new URL(url);
    return ORIGINS.includes(u.origin) ? u.toString() : undefined;
  } catch { return undefined; }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405, origin);

  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // ---- who is calling? -------------------------------------------------
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return reply({ error: 'Fadlan soo gal.' }, 401, origin);

  const { data: who, error: whoErr } = await admin.auth.getUser(jwt);
  if (whoErr || !who?.user) return reply({ error: 'Kalfadhigaagu wuu dhacay. Dib u soo gal.' }, 401, origin);

  const { data: caller } = await admin.from('profiles')
    .select('id, full_name, role, is_active').eq('id', who.user.id).maybeSingle();
  if (!caller || caller.role !== 'maamule' || !caller.is_active) {
    return reply({ error: 'Maamulaha oo keliya ayaa sameyn kara tan.' }, 403, origin);
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ error: 'Codsi khaldan.' }, 400, origin); }
  const redirectTo = safeRedirect(body.redirect_to);

  const log = (action: string, summary: string, recordId?: string) =>
    admin.from('audit_log').insert({
      actor: caller.id, actor_name: caller.full_name,
      action, entity: 'isticmaale', record_id: recordId ?? null, summary,
    });

  // ---- invite ----------------------------------------------------------
  if (body.action === 'invite') {
    const email = String(body.email || '').trim().toLowerCase();
    const fullName = String(body.full_name || '').trim();
    const role = String(body.role || 'xubin');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ error: 'Iimaylku sax ma aha.' }, 400, origin);
    if (fullName.length < 2) return reply({ error: 'Geli magaca qofka.' }, 400, origin);
    if (!ROLES.includes(role)) return reply({ error: 'Door aan la aqoon.' }, 400, origin);

    // A brand-new address gets an invite link; an existing account gets a
    // password link instead, so re-inviting someone never fails.
    let link = await admin.auth.admin.generateLink({
      type: 'invite', email, options: { data: { full_name: fullName }, redirectTo },
    });
    let existed = false;
    if (link.error && /already|registered|exists/i.test(link.error.message)) {
      existed = true;
      link = await admin.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo } });
    }
    if (link.error || !link.data?.user) {
      return reply({ error: 'Xiriirka lama samayn karin: ' + (link.error?.message || 'khalad') }, 500, origin);
    }

    const userId = link.data.user.id;
    // The sign-up trigger always creates 'xubin'; the role is set here, by
    // the server, on an administrator's authority.
    const { error: roleErr } = await admin.from('profiles')
      .update({ role, full_name: fullName, is_active: true }).eq('id', userId);
    if (roleErr) return reply({ error: 'Doorka lama dejin karin: ' + roleErr.message }, 500, origin);

    await admin.from('user_invites').upsert({
      email, role, full_name: fullName, invited_by: caller.id, link_sent_at: new Date().toISOString(),
    });
    await log('casuumay', `${fullName} (${email}) → ${role}`, userId);

    return reply({ link: link.data.properties.action_link, user_id: userId, existed }, 200, origin);
  }

  // ---- reset link ------------------------------------------------------
  if (body.action === 'reset_link') {
    const userId = String(body.user_id || '');
    const { data: target, error } = await admin.auth.admin.getUserById(userId);
    if (error || !target?.user?.email) return reply({ error: 'Isticmaalaha lama helin.' }, 404, origin);

    const link = await admin.auth.admin.generateLink({ type: 'recovery', email: target.user.email, options: { redirectTo } });
    if (link.error) return reply({ error: 'Xiriirka lama samayn karin: ' + link.error.message }, 500, origin);

    const { data: p } = await admin.from('profiles').select('full_name').eq('id', userId).maybeSingle();
    await log('sameeyay xiriir furaha', p?.full_name || target.user.email, userId);
    return reply({ link: link.data.properties.action_link }, 200, origin);
  }

  return reply({ error: 'Hawl aan la aqoon.' }, 400, origin);
});
