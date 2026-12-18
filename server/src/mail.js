// Email delivery. EMAIL_PROVIDER = console | brevo | resend | smtp.
// "console" only logs the email (handy before a provider is set up).
import { PUBLIC_BASE } from './brand.js';
const provider = (process.env.EMAIL_PROVIDER || 'console').toLowerCase();
const FROM_EMAIL = process.env.EMAIL_FROM || 'no-reply@safeng.local';
const FROM_NAME = process.env.EMAIL_FROM_NAME || 'SafeNg';

async function viaBrevo({ to, subject, text, html }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: { name: FROM_NAME, email: FROM_EMAIL }, to: [{ email: to }], subject, textContent: text, htmlContent: html }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${await res.text()}`);
}

async function viaResend({ to, subject, text, html }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `${FROM_NAME} <${FROM_EMAIL}>`, to: [to], subject, text, html }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

let transport;
async function viaSmtp({ to, subject, text, html }) {
  if (!transport) {
    const nodemailer = (await import('nodemailer')).default;
    const port = Number(process.env.SMTP_PORT || 465);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 15_000,
    });
  }
  await transport.sendMail({ from: `"${FROM_NAME}" <${FROM_EMAIL}>`, to, subject, text, html });
}

/** Send one email. Throws if the provider rejects it. */
export async function sendEmail(msg) {
  if (provider === 'brevo') return viaBrevo(msg);
  if (provider === 'resend') return viaResend(msg);
  if (provider === 'smtp') return viaSmtp(msg);
  console.log(`[email:console] -> ${msg.to}\nSubject: ${msg.subject}\n${msg.text}\n`);
}

export function codeEmail(code) {
  const text = `Your SafeNg verification code is ${code}\n\nIt expires in 10 minutes. If you didn't ask for this, you can ignore this email. Nobody from SafeNg will ever ask you for this code.`;
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:auto;padding:24px;color:#101828">
  ${PUBLIC_BASE
    ? `<img src="${PUBLIC_BASE}/brand/logo.png" width="200" height="50" alt="SafeNg" style="display:block;border:0;margin:0 0 20px">`
    : '<h2 style="margin:0 0 16px;color:#0E1A2B">SafeNg</h2>'}
  <p>Your verification code is:</p>
  <p style="font-size:32px;font-weight:800;letter-spacing:8px;margin:16px 0;padding:12px 16px;background:#0B1220;color:#3EE6B5;border-radius:10px;display:inline-block">${code}</p>
  <p style="color:#475467">It expires in 10 minutes. If you didn't ask for this, you can ignore this email.<br>Nobody from SafeNg will ever ask you for this code.</p>
</div>`;
  return { subject: `${code} is your SafeNg code`, text, html };
}

const escHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const linkify = (line) => escHtml(line).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#0E1A2B">${u}</a>`);

/** An alert to an SOS contact: the same words as the text message, with a button to the live page. */
export function alertEmail({ subject, text, url, button, footer, urgent = true }) {
  const lines = text.split('\n').filter(Boolean);
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:auto;padding:24px;color:#101828">
  ${PUBLIC_BASE
    ? `<img src="${PUBLIC_BASE}/brand/logo.png" width="160" height="40" alt="SafeNg" style="display:block;border:0;margin:0 0 20px">`
    : '<h2 style="margin:0 0 16px;color:#0E1A2B">SafeNg</h2>'}
  <p style="font-size:20px;font-weight:800;margin:0 0 12px;color:${urgent ? '#D92D20' : '#067647'}">${escHtml(lines[0] || subject)}</p>
  ${lines.slice(1).map((l) => `<p style="margin:0 0 8px">${linkify(l)}</p>`).join('')}
  ${url && button ? `<p style="margin:20px 0"><a href="${escHtml(url)}" style="display:inline-block;padding:12px 18px;border-radius:10px;background:#0E1A2B;color:#fff;text-decoration:none;font-weight:700">${escHtml(button)}</a></p>` : ''}
  ${footer ? `<p style="color:#667085;font-size:13px;margin-top:24px">${escHtml(footer)}</p>` : ''}
</div>`;
  return { subject, text: footer ? `${text}\n\n${footer}` : text, html };
}
