/**
 * maamul-isticmaale — account administration for the Fiqi Group portal.
 *
 * Why this exists: Supabase's built-in mailer only reaches the project team.
 * This function makes the one-time link itself; the administrator can send
 * it by WhatsApp, and when SMTP is configured (see _shared/mail.ts) it is
 * also emailed to the person in Somali — pass send_email: true.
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
import { layout, mailConfig, mask, sendMail } from '../_shared/mail.ts';

const ROLES = ['maamule', 'xisaabiye', 'guddi', 'xubin'];

// Only these sites may call the function from a browser.
const ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://fiqigroup2026-dev.github.io',
  'https://fiqigroup.vercel.app',
  'https://fiqigroup.org',
  'https://www.fiqigroup.org',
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

  /** Email the link too, when asked and when SMTP is set. Never fails the call. */
  const emailLink = async (kind: 'casuumaad' | 'furaha', to: string, name: string, link: string, role?: string) => {
    if (!body.send_email || !mailConfig().ready) return false;
    const { data: row } = await admin.from('email_outbox').insert({ event: kind, detail: name }).select('id').single();
    const invite = kind === 'casuumaad';
    const { html, text } = layout({
      tone: invite ? 'ok' : 'info', badge: invite ? 'Casuumaad' : 'Furo cusub', kicker: 'Portalka',
      preheader: invite ? 'Akoonkaaga portalka Fiqi Group waa diyaar' : 'Dooro furo cusub',
      title: invite ? 'Lagugu casuumay portalka Fiqi Group' : 'Dooro furo cusub',
      intro: invite
        ? `Asc ${name}. ${caller.full_name} ayaa kuu sameeyay akoon portalka Fiqi Group${role ? ` (doorka: ${role})` : ''}. Riix badhanka si aad u doorato furahaaga.`
        : `Asc ${name}. ${caller.full_name} ayaa kuu sameeyay xiriir aad ku dooran karto furo cusub.`,
      button: { label: invite ? 'Dooro furahaaga' : 'Dooro furo cusub', href: link },
      after: 'Xiriirkani hal mar ayuu shaqeeyaa, waqti kooban kadibna wuu dhacayaa. Ha u gudbin cid kale. Haddii aadan filayn email-kan, iska dhaaf.',
      why: 'Email-kan waxaa diray maamulaha portalka Fiqi Group.',
    });
    try {
      await sendMail({ to, subject: invite ? 'Casuumaad: portalka Fiqi Group' : 'Furo cusub — portalka Fiqi Group', html, text });
      await admin.from('email_outbox').update({ status: 'la diray', subject: invite ? 'Casuumaad' : 'Furo cusub', sent_to: mask(to), sent_at: new Date().toISOString(), attempts: 1 }).eq('id', row!.id);
      return true;
    } catch (e) {
      await admin.from('email_outbox').update({ status: 'khalad', attempts: 1, error: String((e as Error).message || e).slice(0, 500) }).eq('id', row!.id);
      return false;
    }
  };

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

    const emailed = await emailLink('casuumaad', email, fullName, link.data.properties.action_link, role);
    return reply({ link: link.data.properties.action_link, user_id: userId, existed, emailed }, 200, origin);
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
    const emailed = await emailLink('furaha', target.user.email, p?.full_name || '', link.data.properties.action_link);
    return reply({ link: link.data.properties.action_link, emailed }, 200, origin);
  }

  return reply({ error: 'Hawl aan la aqoon.' }, 400, origin);
});
