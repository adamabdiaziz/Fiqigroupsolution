/**
 * Email for Fiqi Group — SMTP settings, one branded Somali layout, sending.
 *
 * The SMTP password lives only in the Edge Function secrets (set in the
 * Supabase dashboard). Nothing here is ever returned to a browser except
 * whether email is configured and which address it sends from.
 *
 *   SMTP_HOST  default smtp.gmail.com
 *   SMTP_PORT  default 465 (Supabase blocks 25 and 587; 465 is TLS from the start)
 *   SMTP_USER  the mailbox, e.g. the organisation's Gmail address
 *   SMTP_PASS  a Gmail *app password* (16 letters), never the real password
 *   SMTP_FROM  optional, e.g. "Fiqi Group <fiqigroup2026@gmail.com>"
 *   SITE_URL   optional, default https://fiqigroup.vercel.app
 */
import nodemailer from 'npm:nodemailer@6.9.16';

export const SITE = (Deno.env.get('SITE_URL') || 'https://fiqigroup.vercel.app').replace(/\/+$/, '');

export function mailConfig() {
  const user = Deno.env.get('SMTP_USER') || '';
  const pass = Deno.env.get('SMTP_PASS') || '';
  const host = Deno.env.get('SMTP_HOST') || 'smtp.gmail.com';
  const port = Number(Deno.env.get('SMTP_PORT') || 465);
  const from = Deno.env.get('SMTP_FROM') || (user ? `Fiqi Group <${user}>` : '');
  return { ready: Boolean(user && pass), host, port, user, pass, from };
}

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
function tx() {
  const c = mailConfig();
  if (!c.ready) throw new Error('Email lama dejin: SMTP_USER iyo SMTP_PASS kuma jiraan sirta shaqada.');
  transport ??= nodemailer.createTransport({
    host: c.host, port: c.port, secure: c.port === 465,
    auth: { user: c.user, pass: c.pass },
    connectionTimeout: 12000, greetingTimeout: 12000, socketTimeout: 20000,
  });
  return transport;
}

export async function sendMail(m: { to: string | string[]; subject: string; html: string; text: string; replyTo?: string }) {
  const c = mailConfig();
  const to = Array.isArray(m.to) ? m.to : [m.to];
  if (!to.length) throw new Error('Cid loo diro ma jirto.');
  await tx().sendMail({
    from: c.from, to: to.length === 1 ? to[0] : c.from, bcc: to.length > 1 ? to : undefined,
    subject: m.subject, html: m.html, text: m.text, replyTo: m.replyTo,
    headers: { 'X-Auto-Response-Suppress': 'All', 'Auto-Submitted': 'auto-generated' },
  });
}

export const isEmail = (s: unknown) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** "f****@gmail.com" — what the log keeps instead of the address. */
export const mask = (e: string) => {
  const [u, d] = e.split('@');
  return `${u.slice(0, 1)}${'*'.repeat(Math.max(2, Math.min(6, u.length - 1)))}@${d}`;
};

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/**
 * One layout for every message: logo, a heading, a short paragraph, an
 * optional table of facts, one button, and a footer saying why it came.
 * Tables and inline styles only — that is what email clients understand.
 */
export function layout(o: {
  preheader: string; title: string; intro: string; rows?: [string, string][]; quote?: string;
  button?: { label: string; href: string }; after?: string; why: string; tone?: 'urgent' | 'normal';
}) {
  const accent = o.tone === 'urgent' ? '#a33a2a' : '#2f5a4b';
  const rows = (o.rows || []).filter(([, v]) => v).map(([k, v]) => `
          <tr><td style="padding:9px 0;border-top:1px solid #e6ece9;color:#5d6f68;font-size:13px;width:38%;vertical-align:top">${esc(k)}</td>
              <td style="padding:9px 0;border-top:1px solid #e6ece9;color:#14261f;font-size:14px;font-weight:600;vertical-align:top">${esc(v)}</td></tr>`).join('');
  const html = `<!doctype html><html lang="so"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:#f2f5f3;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#14261f">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(o.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f5f3"><tr><td align="center" style="padding:28px 14px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
    <tr><td style="padding:0 4px 16px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td><img src="${SITE}/assets/img/mark.png" width="34" height="34" alt="" style="display:block;border-radius:8px"></td>
      <td style="padding-left:10px;font-size:16px;font-weight:700;color:#14261f">Fiqi Group</td></tr></table></td></tr>
    <tr><td style="background:#ffffff;border:1px solid #e1e8e4;border-radius:14px;overflow:hidden">
      <div style="height:4px;background:${accent}"></div>
      <div style="padding:26px 26px 22px">
        <h1 style="margin:0 0 10px;font-size:21px;line-height:1.3;color:#14261f;font-family:Georgia,serif">${esc(o.title)}</h1>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#33463f">${esc(o.intro)}</p>
        ${o.quote ? `<div style="margin:0 0 16px;padding:12px 14px;background:#f5f8f6;border-left:3px solid ${accent};border-radius:6px;font-size:14px;line-height:1.55;color:#33463f;white-space:pre-wrap">${esc(o.quote)}</div>` : ''}
        ${rows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${rows}</table>` : ''}
        ${o.button ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:10px;background:${accent}">
          <a href="${esc(o.button.href)}" style="display:inline-block;padding:12px 20px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none">${esc(o.button.label)}</a></td></tr></table>` : ''}
        ${o.after ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.6;color:#5d6f68">${esc(o.after)}</p>` : ''}
      </div></td></tr>
    <tr><td style="padding:16px 6px 0;font-size:12px;line-height:1.6;color:#71827c">${esc(o.why)}<br>
      Fiqi Group · <a href="${SITE}" style="color:#2f5a4b">${SITE.replace(/^https?:\/\//, '')}</a></td></tr>
  </table></td></tr></table></body></html>`;
  const text = [o.title, '', o.intro, o.quote ? `\n"${o.quote}"\n` : '',
    ...(o.rows || []).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
    o.button ? `\n${o.button.label}: ${o.button.href}` : '', o.after || '', '', '—', o.why, `Fiqi Group · ${SITE}`].join('\n');
  return { html, text };
}
