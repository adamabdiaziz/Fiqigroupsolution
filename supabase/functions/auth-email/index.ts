/**
 * auth-email — Supabase Auth's "send email" hook.
 *
 * Supabase Auth calls this instead of its own mailer whenever it needs to
 * email someone: confirm a new account, reset a password, confirm an email
 * change, a magic link, a re-authentication code. The request is signed
 * (Standard Webhooks) with the secret in integration_secrets.auth_email_hook;
 * nothing is sent unless the signature checks out.
 *
 * Emails go through Resend from the fiqigroup.org domain, in Somali, using
 * the same layout as every other Fiqi Group email.
 *
 * Deploy with --no-verify-jwt: Supabase Auth does not send a user token;
 * the webhook signature is the authentication.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { Webhook } from 'npm:standardwebhooks@1.0.0';
import { SITE, layout, mask, sendMail } from '../_shared/mail.ts';

const URL_BASE = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(URL_BASE, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });

type Payload = {
  user: { id: string; email: string; new_email?: string; user_metadata?: { full_name?: string } };
  email_data: { token: string; token_hash: string; redirect_to: string; email_action_type: string; site_url: string; token_new: string; token_hash_new: string };
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Links may only lead back to our own sites. */
function safeRedirect(r: string | undefined) {
  try {
    const u = new URL(r || '');
    if (['fiqigroup.org', 'www.fiqigroup.org', 'fiqigroup.vercel.app', 'localhost', '127.0.0.1'].includes(u.hostname)) return u.toString();
  } catch { /* fall through */ }
  return `${SITE}/soo-gal.html`;
}
const verifyLink = (hash: string, type: string, redirect: string) =>
  `${URL_BASE}/auth/v1/verify?${new URLSearchParams({ token: hash, type, redirect_to: redirect }).toString()}`;

function compose(p: Payload, to: string, hash: string, code: string) {
  const { email_action_type: type } = p.email_data;
  const name = (p.user.user_metadata?.full_name || '').split(' ')[0];
  const hi = name ? `Asc ${name}.` : 'Asc.';
  const redirect = safeRedirect(p.email_data.redirect_to);
  const link = verifyLink(hash, type, redirect);
  const why = 'Email-kan waxaa loo diray sababtoo ah akoon Fiqi Group ayaa ku xiran iimaylkan.';
  const ignore = 'Haddii aadan adigu codsan, iska dhaaf email-kan — waxba isma beddelayaan.';

  switch (type) {
    case 'signup':
      return { subject: 'Xaqiiji akoonkaaga Fiqi Group', ...layout({
        tone: 'ok', badge: 'Akoon cusub', kicker: 'Ku soo dhawoow', preheader: 'Hal riix ayaa haray si akoonkaagu u furmo',
        title: 'Ku soo dhawoow Fiqi Group', intro: `${hi} Waad ku mahadsan tahay inaad is diiwaan gelisay. Riix badhanka si aad u xaqiijiso iimaylkaaga oo akoonkaagu u furmo.`,
        button: { label: 'Xaqiiji iimaylkayga', href: link },
        rows: [['Iimaylka', to], ['Xiriirku wuu dhacayaa', '24 saac kadib']],
        after: `Akoonkaaga waxaad ku arki kartaa tabarucyadaada, rasiidyadaada iyo xubinnimadaada. ${ignore}`, why }) };
    case 'recovery':
      return { subject: 'Dooro furo cusub — Fiqi Group', ...layout({
        tone: 'info', badge: 'Furo cusub', kicker: 'Akoonkaaga', preheader: 'Xiriir aad ku dooranayso furo cusub',
        title: 'Dooro furo cusub', intro: `${hi} Waxaa la codsaday in furaha akoonkaaga la beddelo. Riix badhanka si aad u doorato furo cusub.`,
        button: { label: 'Dooro furo cusub', href: link },
        figure: code ? { label: 'Ama geli koodhkan', value: code, sub: 'Hal mar ayuu shaqeeyaa' } : undefined,
        after: `Xiriirkani hal mar ayuu shaqeeyaa, waqti kooban kadibna wuu dhacayaa. ${ignore}`, why }) };
    case 'magiclink':
      return { subject: 'Xiriirka soo gelitaanka — Fiqi Group', ...layout({
        tone: 'info', badge: 'Soo gal', kicker: 'Akoonkaaga', preheader: 'Riix si aad u soo gasho',
        title: 'Soo gal Fiqi Group', intro: `${hi} Riix badhanka si aad u soo gasho — furo looma baahna.`,
        button: { label: 'Soo gal', href: link },
        figure: code ? { label: 'Ama geli koodhkan', value: code } : undefined, after: ignore, why }) };
    case 'invite':
      return { subject: 'Casuumaad: Fiqi Group', ...layout({
        tone: 'ok', badge: 'Casuumaad', kicker: 'Portalka', preheader: 'Lagugu casuumay Fiqi Group',
        title: 'Lagugu casuumay Fiqi Group', intro: `${hi} Akoon ayaa laguu sameeyay. Riix badhanka si aad u doorato furahaaga.`,
        button: { label: 'Aqbal casuumaadda', href: link }, after: ignore, why }) };
    case 'email_change':
      return { subject: 'Xaqiiji beddelka iimaylka — Fiqi Group', ...layout({
        tone: 'gold', badge: 'Iimayl cusub', kicker: 'Akoonkaaga', preheader: 'Xaqiiji beddelka iimaylka akoonkaaga',
        title: 'Xaqiiji beddelka iimaylka', intro: `${hi} Waxaa la codsaday in iimaylka akoonkaaga laga beddelo ${p.user.email} loona beddelo ${p.user.new_email || 'iimayl cusub'}. Riix si aad u xaqiijiso.`,
        button: { label: 'Xaqiiji beddelka', href: link }, after: ignore, why }) };
    case 'reauthentication':
      return { subject: `Koodhkaaga xaqiijinta: ${code}`, ...layout({
        tone: 'gold', badge: 'Kood', kicker: 'Akoonkaaga', preheader: `Koodhkaagu waa ${code}`,
        title: 'Koodhka xaqiijinta', intro: `${hi} Geli koodhkan si aad u xaqiijiso inay adiga tahay.`,
        figure: { label: 'Koodhka', value: code, sub: 'Ha la wadaagin cid kale' }, after: ignore, why }) };
    default:
      // Security notices (password changed, factor added…): short and plain.
      return { subject: 'Ogeysiis amni — akoonkaaga Fiqi Group', ...layout({
        tone: 'info', badge: 'Amni', kicker: 'Akoonkaaga', preheader: 'Isbeddel ayaa ku dhacay akoonkaaga',
        title: 'Isbeddel ayaa ku dhacay akoonkaaga', intro: `${hi} Isbeddel ammaan ah ayaa lagu sameeyay akoonkaaga Fiqi Group. Haddii aad adigu samaysay, waxba ha samayn.`,
        button: { label: 'Fur akoonkaaga', href: `${SITE}/soo-gal.html` },
        after: 'Haddii aadan adigu samayn, isla markiiba beddel furahaaga oo la xiriir maamulaha.', why }) };
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: { http_code: 405, message: 'method' } }, 405);
  const payload = await req.text();
  const { data: k } = await admin.from('integration_secrets').select('value').eq('name', 'auth_email_hook').maybeSingle();
  if (!k?.value) return json({ error: { http_code: 500, message: 'hook secret missing' } }, 500);
  let p: Payload;
  try {
    p = new Webhook(k.value.replace(/^v1,whsec_/, '')).verify(payload, Object.fromEntries(req.headers)) as Payload;
  } catch {
    return json({ error: { http_code: 401, message: 'invalid signature' } }, 401);
  }

  const d = p.email_data;
  // Email change with "secure email change" on: both addresses confirm. The
  // field names are reversed for backward compatibility (Supabase docs):
  // token_hash_new + token go to the CURRENT address, token_hash + token_new to the NEW one.
  const jobs: { to: string; hash: string; code: string }[] = [];
  if (d.email_action_type === 'email_change' && p.user.new_email) {
    if (d.token_hash_new) jobs.push({ to: p.user.email, hash: d.token_hash_new, code: d.token });
    jobs.push({ to: p.user.new_email, hash: d.token_hash, code: d.token_new || d.token });
  } else {
    jobs.push({ to: p.user.email, hash: d.token_hash, code: d.token });
  }

  try {
    for (const j of jobs) {
      const m = compose(p, j.to, j.hash, j.code);
      await sendMail({ to: j.to, subject: m.subject, html: m.html, text: m.text, tag: `akoon_${d.email_action_type}` });
      await admin.from('email_outbox').insert({ event: 'akoon', detail: d.email_action_type, status: 'la diray', subject: m.subject, sent_to: mask(j.to), sent_at: new Date().toISOString(), attempts: 1 });
    }
    return json({});
  } catch (e) {
    const msg = String((e as Error).message || e).slice(0, 400);
    await admin.from('email_outbox').insert({ event: 'akoon', detail: d.email_action_type, status: 'khalad', error: msg, attempts: 1 });
    return json({ error: { http_code: 500, message: msg } }, 500);
  }
});
