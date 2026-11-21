/**
 * Email for Fiqi Group — sending (Resend, with SMTP as a fallback) and the
 * one branded layout every message uses.
 *
 * Secrets (Supabase → Edge Functions → Secrets), never in the repo:
 *   RESEND_API_KEY   preferred: sends through Resend from the verified
 *                    fiqigroup.org domain
 *   MAIL_FROM        optional, default "Fiqi Group <ogeysiis@fiqigroup.org>"
 *   MAIL_REPLY_TO    optional, where replies go (default: none)
 *   SMTP_USER/PASS   optional fallback (e.g. Gmail app password, port 465)
 *   SITE_URL         optional, default https://fiqigroup.org
 *
 * Design: a deep-green header with the mark, a colour strip that says what
 * kind of message it is (emerald = good news, coral = urgent, saffron =
 * needs a decision, sky = information), a status badge, a serif headline,
 * an optional big figure or 4-step tracker, a facts card, one solid button
 * that renders in every client (Outlook included), and a quiet footer.
 * Light by default; Apple Mail and others that support it get dark mode.
 */
import nodemailer from 'npm:nodemailer@6.9.16';

export const SITE = (Deno.env.get('SITE_URL') || 'https://fiqigroup.org').replace(/\/+$/, '');
const RESEND = 'https://api.resend.com';

export function mailConfig() {
  const resend = Deno.env.get('RESEND_API_KEY') || '';
  const user = Deno.env.get('SMTP_USER') || '';
  const pass = Deno.env.get('SMTP_PASS') || '';
  const host = Deno.env.get('SMTP_HOST') || 'smtp.gmail.com';
  const port = Number(Deno.env.get('SMTP_PORT') || 465);
  const provider = resend ? 'resend' : user && pass ? 'smtp' : null;
  const from = Deno.env.get('MAIL_FROM') || Deno.env.get('SMTP_FROM') || (resend ? 'Fiqi Group <ogeysiis@fiqigroup.org>' : user ? `Fiqi Group <${user}>` : '');
  return { ready: Boolean(provider), provider, resend, host: resend ? 'api.resend.com' : host, port: resend ? 443 : port, user, pass, from,
    replyTo: Deno.env.get('MAIL_REPLY_TO') || undefined };
}

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
function smtp() {
  const c = mailConfig();
  transport ??= nodemailer.createTransport({ host: c.host, port: c.port, secure: c.port === 465, auth: { user: c.user, pass: c.pass },
    connectionTimeout: 12000, greetingTimeout: 12000, socketTimeout: 20000 });
  return transport;
}

export type Outgoing = { to: string | string[]; subject: string; html: string; text: string; replyTo?: string; tag?: string; headers?: Record<string, string> };

/**
 * Send one message. Several recipients each get their own copy (Resend batch,
 * or BCC over SMTP), so no one sees anyone else's address.
 */
export async function sendMail(m: Outgoing) {
  const c = mailConfig();
  if (!c.ready) throw new Error('Email lama dejin: RESEND_API_KEY (ama SMTP_USER/SMTP_PASS) kuma jiraan sirta shaqada.');
  const to = (Array.isArray(m.to) ? m.to : [m.to]).filter(Boolean);
  if (!to.length) throw new Error('Cid loo diro ma jirto.');
  const replyTo = m.replyTo || c.replyTo;
  const headers = { 'X-Auto-Response-Suppress': 'All', 'Auto-Submitted': 'auto-generated', ...(m.headers || {}) };

  if (c.provider === 'resend') {
    const one = (addr: string) => ({
      from: c.from, to: [addr], subject: m.subject, html: m.html, text: m.text, headers,
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(m.tag ? { tags: [{ name: 'event', value: m.tag.replace(/[^a-zA-Z0-9_-]/g, '_') }] } : {}),
    });
    for (let i = 0; i < to.length; i += 100) {
      const chunk = to.slice(i, i + 100);
      const res = await fetch(`${RESEND}/emails${chunk.length > 1 ? '/batch' : ''}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${c.resend}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(chunk.length > 1 ? chunk.map(one) : one(chunk[0])),
      });
      if (!res.ok) {
        let why = '';
        try { const j = await res.json(); why = j?.message || j?.error || ''; } catch { /* not JSON */ }
        throw new Error(`Resend ${res.status}: ${why || res.statusText}`);
      }
    }
    return;
  }
  await smtp().sendMail({
    from: c.from, to: to.length === 1 ? to[0] : c.from, bcc: to.length > 1 ? to : undefined,
    subject: m.subject, html: m.html, text: m.text, replyTo, headers,
  });
}

export const isEmail = (s: unknown) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** "f****@gmail.com" — what the log keeps instead of the address. */
export const mask = (e: string) => {
  const [u, d] = e.split('@');
  return `${u.slice(0, 1)}${'*'.repeat(Math.max(2, Math.min(6, u.length - 1)))}@${d}`;
};

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/* ------------------------------------------------------------------ design */

export type Tone = 'ok' | 'urgent' | 'gold' | 'info' | 'normal';
const TONES: Record<Tone, { strip: string; button: string; badgeBg: string; badgeFg: string; soft: string }> = {
  ok:     { strip: '#12B76A', button: '#067647', badgeBg: '#D7F5E6', badgeFg: '#05603A', soft: '#ECFBF3' },
  normal: { strip: '#12B76A', button: '#067647', badgeBg: '#D7F5E6', badgeFg: '#05603A', soft: '#ECFBF3' },
  urgent: { strip: '#F04438', button: '#C2252F', badgeBg: '#FDE7E7', badgeFg: '#A3161E', soft: '#FFF4F3' },
  gold:   { strip: '#F5A524', button: '#B45309', badgeBg: '#FFF0D2', badgeFg: '#8A4B05', soft: '#FFF9EC' },
  info:   { strip: '#0EA5E9', button: '#0369A1', badgeBg: '#DFF2FD', badgeFg: '#075985', soft: '#F0F9FF' },
};

export type LayoutInput = {
  preheader: string; title: string; intro: string; why: string;
  tone?: Tone; badge?: string; kicker?: string;
  figure?: { label: string; value: string; sub?: string };
  steps?: { labels: string[]; at: number; stopped?: boolean };
  rows?: [string, string][]; quote?: string; quoteBy?: string;
  button?: { label: string; href: string }; secondary?: { label: string; href: string };
  after?: string; unsubscribe?: string;
};

const SERIF = `'Spectral',Georgia,'Times New Roman',serif`;
const SANS = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;

export function layout(o: LayoutInput) {
  const t = TONES[o.tone || 'normal'];
  const rows = (o.rows || []).filter(([, v]) => v);
  const factRows = rows.map(([k, v], i) => `
        <tr>
          <td class="fx-k" style="padding:12px 16px;${i ? 'border-top:1px solid #E3EAE6;' : ''}font:500 13px/1.4 ${SANS};color:#5E7268;width:40%;vertical-align:top">${esc(k)}</td>
          <td class="fx-v" style="padding:12px 16px;${i ? 'border-top:1px solid #E3EAE6;' : ''}font:600 14.5px/1.45 ${SANS};color:#0B1F17;vertical-align:top">${esc(v)}</td>
        </tr>`).join('');

  const steps = o.steps ? `
      <tr><td style="padding:4px 32px 22px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          ${o.steps.labels.map((l, i) => {
            const done = i <= o.steps!.at;
            const stopped = o.steps!.stopped && i === o.steps!.at;
            const dot = stopped ? '#F04438' : done ? t.strip : '#D5DFD9';
            return `<td width="${Math.floor(100 / o.steps!.labels.length)}%" style="vertical-align:top;padding-right:6px">
              <div style="height:6px;border-radius:3px;background:${dot};font-size:0;line-height:0">&nbsp;</div>
              <div class="fx-step" style="padding-top:8px;font:${done ? 700 : 500} 12px/1.3 ${SANS};color:${done ? '#0B1F17' : '#7C8F86'}">${esc(l)}</div>
            </td>`;
          }).join('')}
        </tr></table>
      </td></tr>` : '';

  const figure = o.figure ? `
      <tr><td style="padding:0 32px 22px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${t.soft};border-radius:16px" class="fx-soft"><tr><td style="padding:18px 20px">
          <div style="font:700 11px/1.2 ${SANS};letter-spacing:1.4px;text-transform:uppercase;color:${t.badgeFg}">${esc(o.figure.label)}</div>
          <div style="font:600 36px/1.15 ${SERIF};color:#0B1F17;padding-top:6px" class="fx-ink">${esc(o.figure.value)}</div>
          ${o.figure.sub ? `<div style="font:500 13px/1.4 ${SANS};color:#5E7268;padding-top:4px">${esc(o.figure.sub)}</div>` : ''}
        </td></tr></table>
      </td></tr>` : '';

  const quote = o.quote ? `
      <tr><td style="padding:0 32px 22px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td width="4" style="background:${t.strip};border-radius:2px;font-size:0">&nbsp;</td>
          <td class="fx-quote" style="padding:4px 0 4px 16px;font:italic 400 15.5px/1.6 ${SERIF};color:#2B4037;white-space:pre-wrap">${esc(o.quote)}${o.quoteBy ? `<div style="font:normal 600 12.5px/1.4 ${SANS};color:#5E7268;padding-top:8px">— ${esc(o.quoteBy)}</div>` : ''}</td>
        </tr></table>
      </td></tr>` : '';

  const button = o.button ? `
      <tr><td style="padding:2px 32px ${o.secondary ? 10 : 26}px">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td bgcolor="${t.button}" style="border-radius:12px;background:${t.button}">
            <a href="${esc(o.button.href)}" style="display:inline-block;padding:14px 26px;font:700 15px/1 ${SANS};color:#FFFFFF;text-decoration:none;border-radius:12px">${esc(o.button.label)}&nbsp;&nbsp;&rarr;</a>
          </td>
        </tr></table>
      </td></tr>` : '';
  const secondary = o.secondary ? `
      <tr><td style="padding:0 32px 26px"><a href="${esc(o.secondary.href)}" style="font:600 14px/1.4 ${SANS};color:${t.button};text-decoration:underline">${esc(o.secondary.label)}</a></td></tr>` : '';

  const html = `<!doctype html>
<html lang="so" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(o.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Spectral:wght@600&display=swap" rel="stylesheet">
<style>
  body{margin:0;padding:0;-webkit-text-size-adjust:100%}
  a{color:inherit}
  @media (max-width:620px){ .fx-pad{padding-left:20px!important;padding-right:20px!important} .fx-h1{font-size:24px!important} }
  @media (prefers-color-scheme:dark){
    .fx-bg{background:#060F0B!important} .fx-card{background:#0E1B16!important;border-color:#1F342B!important}
    .fx-ink,.fx-h1,.fx-v,.fx-step{color:#ECF6F1!important} .fx-p,.fx-quote{color:#C2D5CB!important} .fx-k,.fx-foot{color:#8BA397!important}
    .fx-facts{background:#12221B!important;border-color:#1F342B!important} .fx-soft{background:#12221B!important}
    .fx-k,.fx-v{border-color:#1F342B!important}
  }
</style>
</head>
<body class="fx-bg" style="margin:0;padding:0;background:#EAF0EC">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(o.preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="fx-bg" style="background:#EAF0EC"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">

    <!-- header -->
    <tr><td bgcolor="#052E21" style="background:#052E21;background-image:linear-gradient(135deg,#03140E 0%,#0A4A33 60%,#0F6B47 100%);border-radius:22px 22px 0 0;padding:22px 28px" class="fx-pad">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td width="46" style="vertical-align:middle">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border-radius:12px;padding:5px">
            <img src="${SITE}/assets/img/mark.png" width="32" height="32" alt="Fiqi Group" style="display:block;border:0;border-radius:6px">
          </td></tr></table>
        </td>
        <td style="vertical-align:middle;padding-left:12px">
          <div style="font:800 16px/1.2 ${SANS};color:#FFFFFF">Fiqi Group</div>
          <div style="font:500 11.5px/1.3 ${SANS};color:#A7D7C0">Garasho Dhaqan iyo Guri Nabaddeed</div>
        </td>
        <td align="right" style="vertical-align:middle;font:800 10.5px/1.2 ${SANS};letter-spacing:1.4px;text-transform:uppercase;color:#FFC14D">${esc(o.kicker || 'Ogeysiis')}</td>
      </tr></table>
    </td></tr>
    <tr><td height="5" bgcolor="${t.strip}" style="background:${t.strip};height:5px;font-size:0;line-height:0">&nbsp;</td></tr>

    <!-- body -->
    <tr><td class="fx-card" bgcolor="#FFFFFF" style="background:#FFFFFF;border:1px solid #E1E9E4;border-top:0;border-radius:0 0 22px 22px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td class="fx-pad" style="padding:30px 32px 6px">
          ${o.badge ? `<span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${t.badgeBg};font:800 11.5px/1 ${SANS};letter-spacing:.6px;text-transform:uppercase;color:${t.badgeFg}">&#9679;&nbsp; ${esc(o.badge)}</span>` : ''}
          <h1 class="fx-h1" style="margin:${o.badge ? '16px' : '0'} 0 12px;font:600 28px/1.22 ${SERIF};color:#0B1F17;letter-spacing:-.3px">${esc(o.title)}</h1>
          <p class="fx-p" style="margin:0 0 22px;font:400 16px/1.65 ${SANS};color:#2B4037">${esc(o.intro)}</p>
        </td></tr>
        ${figure}${steps}${quote}
        ${factRows ? `<tr><td class="fx-pad" style="padding:0 32px 24px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="fx-facts" style="background:#F6F9F7;border:1px solid #E3EAE6;border-radius:16px">${factRows}
          </table></td></tr>` : ''}
        ${button}${secondary}
        ${o.after ? `<tr><td class="fx-pad" style="padding:0 32px 28px"><p class="fx-k" style="margin:0;font:400 13.5px/1.6 ${SANS};color:#5E7268">${esc(o.after)}</p></td></tr>` : ''}
      </table>
    </td></tr>

    <!-- footer -->
    <tr><td style="padding:22px 20px 8px" align="center">
      <p class="fx-foot" style="margin:0 0 10px;font:400 12.5px/1.6 ${SANS};color:#6B7F75">${esc(o.why)}</p>
      <p class="fx-foot" style="margin:0;font:600 12.5px/1.6 ${SANS};color:#6B7F75">
        <a href="${SITE}" style="color:#06733F;text-decoration:none">fiqigroup.org</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${SITE}/xisaabtanka.html" style="color:#06733F;text-decoration:none">Sida aan u xisaabtanno</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${SITE}/siyaasadda.html" style="color:#06733F;text-decoration:none">Asturnaanta</a>
      </p>
      ${o.unsubscribe ? `<p class="fx-foot" style="margin:10px 0 0;font:400 12px/1.6 ${SANS};color:#6B7F75">Ma rabtid email-yadan? <a href="${esc(o.unsubscribe)}" style="color:#6B7F75;text-decoration:underline">Jooji hal riix</a></p>` : ''}
      <p class="fx-foot" style="margin:12px 0 0;font:400 11.5px/1.5 ${SANS};color:#93A49B">Fiqi Group · Buurtinle, Gobolka Nugaal, Soomaaliya</p>
    </td></tr>

  </table>
</td></tr></table>
</body></html>`;

  const text = [
    `FIQI GROUP — ${o.kicker || 'Ogeysiis'}`, '',
    o.badge ? `[${o.badge}]` : '', o.title, '', o.intro,
    o.figure ? `\n${o.figure.label}: ${o.figure.value}${o.figure.sub ? ` (${o.figure.sub})` : ''}` : '',
    o.steps ? `\nXaaladda: ${o.steps.labels.map((l, i) => (i <= o.steps!.at ? `[${l}]` : l)).join(' > ')}` : '',
    o.quote ? `\n"${o.quote}"${o.quoteBy ? ` — ${o.quoteBy}` : ''}\n` : '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    o.button ? `\n${o.button.label}: ${o.button.href}` : '',
    o.secondary ? `${o.secondary.label}: ${o.secondary.href}` : '',
    o.after || '', '', '—', o.why, `Fiqi Group · ${SITE}`,
    o.unsubscribe ? `Jooji: ${o.unsubscribe}` : '',
  ].filter((x) => x !== '').join('\n');
  return { html, text };
}
