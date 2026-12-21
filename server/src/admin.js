// SafeNg admin dashboard: server-rendered, with individual admin accounts and roles.
// Mounted at /admin. Sees live SOS incidents, crime reports, rides and a hotspot map.
import { sendEmail } from './mail.js';
import { donateInfo, receiptWhatsapp } from './donate.js';
import { eligibleUsers, morningEmail, runNewsletter, saveSettings, settings as newsletterSettings } from './newsletter.js';
import express from 'express';
import crypto from 'node:crypto';
import * as db from './db.js';
import { PUBLIC_BASE, iconLinks, markSvg } from './brand.js';
import { policeLines } from './police.js';
import { smsFor } from './smsText.js';
import { CONTEXTS, EMERGENCY_TYPES, GENDERS, WATCH_SITUATIONS } from './emergency.js';
import {
  MIN_PASSWORD,
  ROLES,
  ROLE_HELP,
  ROLE_LABELS,
  activeAdminCount,
  audit,
  burnTime,
  can,
  createAdmin,
  endSession,
  ensureBootstrapAdmin,
  findAdminByEmail,
  generatePassword,
  hashPassword,
  listAdmins,
  normEmail,
  passwordProblem,
  sessionUser,
  sessionRemembered,
  startSession,
  verifyPassword,
} from './adminAuth.js';
import { listAppUsers } from './users.js';
import { mediaPlayer } from './pages.js';
import { FAMILY_EXTRA, MONTH, PLANS, PLAN_KEYS, findByPayCode, payAccount, planOf, priceFor, prices, setPayAccount, setPrices } from './plans.js';

export const REPORT_STATUSES = {
  new: 'New',
  reviewing: 'Reviewing',
  forwarded: 'Sent to police',
  closed: 'Closed',
};

// ---------- helpers ----------
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const time = (t) => (t ? new Date(t).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' }) : '—');
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
};
const mapsUrl = (l) => `https://www.google.com/maps?q=${l.lat},${l.lng}`;
/** Google Maps search for police around a point (for when our station list came back empty). */
const policeSearchUrl = (l) => `https://www.google.com/maps/search/police/@${l.lat.toFixed(6)},${l.lng.toFixed(6)},15z`;
const place = (l) => (l ? esc(l.address || `${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}`) : '<span class="muted">Unknown</span>');
const DAY = 24 * 60 * 60_000;
/** Start of the current month in Lagos time. */
function monthStart() {
  const lagos = new Date(Date.now() + 60 * 60_000); // UTC+1, no daylight saving
  return Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), 1) - 60 * 60_000;
}
const reportStatus = (r) => r.status || 'new';
const lastLoc = (i) => i.locations?.[i.locations.length - 1];

// Failed-login throttle, keyed by IP and by email: 5 failures per 15 minutes.
const failures = new Map();
const recentFailures = (key) => {
  const recent = (failures.get(key) || []).filter((t) => Date.now() - t < 15 * 60_000);
  failures.set(key, recent);
  return recent;
};
const tooManyFailures = (...keys) => keys.some((k) => recentFailures(k).length >= 5);
const recordFailure = (...keys) => keys.forEach((k) => recentFailures(k).push(Date.now()));

/** 08031234567 -> 0803•••4567 for roles that don't need full numbers. */
// wa.me needs the international number without "+"; local Nigerian numbers (0803…) get 234.
const waDigits = (p) => {
  const d = String(p).replace(/\D/g, '');
  return /^0\d{10}$/.test(d) ? `234${d.slice(1)}` : d;
};
/** The incident's contacts with names (older incidents only stored phone numbers). */
const incidentContacts = (i) => (i.contacts?.length ? i.contacts : (i.phones || []).map((phone) => ({ phone })));
const maskPhone = (p) => String(p).replace(/^(\+?\d{4})\d+(\d{4})$/, '$1•••$2');
/** ada.okafor@gmail.com -> a•••@gmail.com for roles that don't need full addresses. */
/** Safe inside a single-quoted JS string in an HTML attribute (then HTML-escaped by esc). */
const jsq = (v) => String(v).replace(/[\\'"\n\r<>]/g, ' ');
const maskEmail = (e) => String(e).replace(/^(.)[^@]*(@.*)$/, '$1•••$2');
const PLATFORM_LABELS = { android: 'Android', ios: 'iPhone', web: 'Web', unknown: 'Unknown' };
/** Opened from the home-screen icon (downloaded web app) or uses the native app. */
const downloaded = (u) => !!u.installedAt || u.platform === 'android' || u.platform === 'ios';
/** Only opened SafeNg: never gave a name or email. Kept apart from users so the list has no blanks. */
const isVisitor = (u) => !u.name && !u.email && !u.google && planOf(u).plan === 'free';
const signedUpUsers = () => listAppUsers().filter((u) => !isVisitor(u));
const setupDone = (u) => u.setup !== false;
const setupBadge = (u) => (setupDone(u) ? '' : ' <span class="badge">setup not finished</span>');

const WATCH_PHOTO_KINDS = { place: 'Building / place', person: 'Person', vehicle: 'Vehicle', other: 'Identification' };
const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString('en-NG')}`;
/** Plan badge, with "until" when paid. Family cover shows as Gold (family). */
function planBadge(u, withDate = false) {
  const p = planOf(u);
  if (p.plan === 'free') return '<span class="badge">Free</span>';
  const cls = p.plan === 'gold' ? 'b-amber' : 'b-blue';
  const until = withDate && p.until ? ` <span class="muted">until ${esc(new Date(p.until).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos', dateStyle: 'medium' }))}</span>` : '';
  return `<span class="badge ${cls}">${PLANS[p.plan].name}${p.via ? ' (family)' : ''}</span>${until}`;
}
/** Silver/Gold badge for an SOS from a paying user (Gold = priority team follow-up); nothing for Free. */
function paidBadge(userId) {
  const u = userId && db.get('users', userId);
  return u && planOf(u).plan !== 'free' ? planBadge(u) : '';
}
/** Every recorded payment, newest first, with the user it belongs to. */
const allPayments = () =>
  listAppUsers()
    .flatMap((u) => (u.payments || []).map((p) => ({ ...p, user: u })))
    .sort((a, b) => b.at - a.at);

// ---------- layout ----------
const NAV = [
  ['/admin', 'Overview', 'viewer'],
  ['/admin/incidents', 'SOS incidents', 'viewer'],
  ['/admin/reports', 'Crime reports', 'viewer'],
  ['/admin/app-users', 'App users', 'viewer'],
  ['/admin/rides', 'Rides', 'viewer'],
  ['/admin/payments', 'Payments', 'responder'],
  ['/admin/donations', 'Donations', 'responder'],
  ['/admin/newsletter', 'Newsletter', 'admin'],
  ['/admin/map', 'Hotspot map', 'viewer'],
  ['/admin/game-ideas', 'Game ideas', 'viewer'],
  ['/admin/users', 'Admins', 'admin'],
  ['/admin/audit', 'Activity log', 'admin'],
];

function page(res, { title, active, body, refresh, head = '' }) {
  res.type('html').send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
${refresh ? `<meta http-equiv="refresh" content="${refresh}">` : ''}
<title>${esc(title)} · SafeNg Admin</title>
${iconLinks}
${head}
<style>
  :root{--bg:#0b1220;--surface:#121b2c;--alt:#1a2538;--border:#2a3750;--text:#f2f4f7;--muted:#98a2b3;--mint:#3ee6b5;--navy:#0b1220;--red:#e5322d;--green:#12b76a;--amber:#f79009;--blue:#2e90fa}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  a{color:var(--mint)}
  header{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:12px 20px;border-bottom:1px solid var(--border);background:var(--surface);position:sticky;top:0;z-index:1000}
  header .brand{display:flex;align-items:center;gap:8px;font-size:18px;font-weight:700;letter-spacing:-.02em;margin-right:8px;color:var(--text);text-decoration:none}
  header .brand small{font-size:12px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--mint)}
  header nav{display:flex;gap:4px;flex-wrap:wrap;flex:1}
  header nav a{color:var(--muted);text-decoration:none;padding:6px 10px;border-radius:8px}
  header nav a.on{color:var(--text);background:var(--alt)}
  main{padding:20px;max-width:1200px;margin:0 auto}
  h1{font-size:22px;margin:0 0 16px} h2{font-size:16px;margin:24px 0 10px}
  .muted{color:var(--muted)}
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
  .stat{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:14px}
  .stat b{display:block;font-size:28px} .stat.alert{border-color:var(--red);background:#3a0d0b}
  .card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:16px;margin-bottom:14px}
  table{width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--border);border-radius:12px;overflow:hidden}
  th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--border);vertical-align:top}
  th{color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.04em;background:var(--alt)}
  tr:last-child td{border-bottom:0}
  tr.link{cursor:pointer} tr.link:hover td{background:var(--alt)}
  .badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;background:var(--alt);white-space:nowrap}
  .b-red{background:var(--red);color:#fff}.b-green{background:#0b3d2a;color:#6ce9a6}.b-amber{background:#4a2c05;color:#fec84b}.b-blue{background:#102a56;color:#84caff}
  .filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center}
  .filters a{padding:6px 12px;border-radius:999px;border:1px solid var(--border);color:var(--text);text-decoration:none;font-size:14px}
  .filters a.on{background:var(--mint);border-color:var(--mint);color:var(--navy);font-weight:600}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
  .grid img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:8px;display:block}
  .grid figure{margin:0} figcaption{font-size:12px;color:var(--muted);margin-top:4px}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:14px} @media(max-width:800px){.two{grid-template-columns:1fr}}
  input,select,textarea,button{font:inherit;color:var(--text);background:var(--alt);border:1px solid var(--border);border-radius:8px;padding:8px 10px}
  textarea{width:100%;min-height:70px} button{cursor:pointer;background:var(--mint);border-color:var(--mint);color:var(--navy);font-weight:600}
  button.danger{background:var(--red);border-color:var(--red);color:#fff} button.plain{background:transparent;border-color:var(--border);color:var(--text)}
  form.inline{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  audio{width:100%;max-width:420px} video.clip{width:100%;max-width:480px;border-radius:10px;background:#000;display:block} ul.notes{padding-left:18px} .notes li{margin-bottom:6px}
  .thumb{width:44px;height:44px;object-fit:cover;border-radius:6px}
  a.act{display:inline-block;padding:4px 10px;border-radius:999px;border:1px solid var(--border);text-decoration:none;font-size:13px;font-weight:600;color:var(--text)}
  a.act.wa{background:#25d366;border-color:#25d366;color:#0b1220}
  table.contacts td{padding:8px 10px}
  td{overflow-wrap:anywhere}
  /* Phones: menu becomes a swipeable row, tables become one card per row (labels come from data-label). */
  @media(max-width:700px){
    header{padding:10px 14px;gap:8px 10px}
    header .brand{margin-right:auto}
    header .who{font-size:13px;order:1}
    header form{order:2}
    header nav{order:3;flex:1 0 100%;flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;margin:0 -14px;padding:0 14px 2px}
    header nav::-webkit-scrollbar{display:none}
    header nav a{white-space:nowrap;flex:none}
    main{padding:14px}
    h1{font-size:20px}
    .stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .stat{padding:12px} .stat b{font-size:24px}
    .card{padding:14px}
    table.stack,table.stack tbody,table.stack tr,table.stack td{display:block;width:100%}
    table.stack thead{display:none}
    table.stack tr{padding:10px 12px;border-bottom:1px solid var(--border)}
    table.stack tr:last-child{border-bottom:0}
    table.stack td{display:flex;gap:10px;border:0;padding:3px 0}
    table.stack td::before{content:attr(data-label);flex:0 0 92px;color:var(--muted);font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;padding-top:3px}
    table.stack td[data-label=""]::before{display:none}
    table.stack td>.v{flex:1;min-width:0}
    table.stack td:has(>.v:empty){display:none}
    table.contacts tbody{display:block}
    table.contacts tr{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;padding:10px 12px;border-bottom:1px solid var(--border)}
    table.contacts tr:last-child{border-bottom:0}
    table.contacts td{padding:0;border:0}
    form.inline input,form.inline select{flex:1 1 140px;min-width:0}
    audio{max-width:100%}
  }
</style></head><body>
<header><a class="brand" href="/admin">${markSvg(28)}safeng <small>Admin</small></a>
<nav>${NAV.filter(([, , role]) => can(res.locals.user, role))
    .map(([href, label]) => `<a href="${href}" class="${active === href ? 'on' : ''}">${label}</a>`)
    .join('')}</nav>
${res.locals.user ? `<a href="/admin/account" class="muted who" style="text-decoration:none">${esc(res.locals.user.name)} · ${ROLE_LABELS[res.locals.user.role]}</a>` : ''}
<form method="post" action="/admin/logout"><button class="plain">Log out</button></form></header>
<main>${flash(res)}${stackTables(body)}</main></body></html>`);
}

// Labels every cell of a table that has a header row with its column name (data-label), so on phones
// each row can be shown as a small card ("Category: One-chance") instead of a table wider than the screen.
function stackTables(html) {
  return html.replace(/<table([^>]*)><thead>([\s\S]*?)<\/thead>([\s\S]*?)<\/table>/g, (_m, attrs, head, rest) => {
    const labels = [...head.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((x) => x[1].replace(/<[^>]+>/g, '').replace(/"/g, '&quot;').trim());
    const rows = rest.replace(/<tr([^>]*)>([\s\S]*?)<\/tr>/g, (_r, trAttrs, cells) => {
      let i = 0;
      // The cell's content goes in one <div> so it stays a single block next to its label.
      const labelled = cells.replace(/<td\b([^>]*)>([\s\S]*?)<\/td>/g, (_c, a, inner) => {
        const label = /colspan/.test(a) ? '' : labels[i] ?? '';
        i++;
        return `<td data-label="${label}"${a}><div class="v">${inner.trim()}</div></td>`;
      });
      return `<tr${trAttrs}>${labelled}</tr>`;
    });
    const cls = /class="/.test(attrs) ? attrs.replace('class="', 'class="stack ') : `${attrs} class="stack"`;
    return `<table${cls}><thead>${head}</thead>${rows}</table>`;
  });
}

// One-time message passed through the redirect URL (?ok=… or ?err=…).
function flash(res) {
  const q = res.req.query;
  if (q.ok) return `<div class="card" style="border-color:var(--green)">${esc(String(q.ok).slice(0, 200))}</div>`;
  if (q.err) return `<div class="card" style="border-color:var(--red)">${esc(String(q.err).slice(0, 200))}</div>`;
  return '';
}

const incidentBadge = (i) =>
  i.resolved
    ? `<span class="badge b-green">${i.closedBy === 'admin' ? `Closed by ${esc(i.closedByName || 'admin')}` : 'Safe'}</span>`
    : `<span class="badge b-red">ACTIVE</span>`;
const typeBadge = (i) =>
  i.type
    ? `<span class="badge ${i.type === 'missed_checkin' ? 'b-amber' : 'b-blue'}">${esc(EMERGENCY_TYPES[i.type] || i.type)}</span>`
    : '<span class="muted">Not given</span>';
const genderLabel = (g) => (g && g !== 'unspecified' ? GENDERS[g] : '');
const statusBadge = (s) =>
  `<span class="badge ${{ new: 'b-red', reviewing: 'b-amber', forwarded: 'b-blue', closed: 'b-green' }[s] || ''}">${esc(REPORT_STATUSES[s] || s)}</span>`;

/** Contacts with Call / WhatsApp buttons for Responders; Viewers see names and partly hidden numbers. */
function contactsTable(contacts, user, waHref) {
  if (!contacts.length) return '<p class="muted">None.</p>';
  const full = can(user, 'responder');
  return `<table class="contacts"><tbody>${contacts
    .map(
      (c, n) => `<tr><td><b>${esc(c.name || 'Contact')}</b>${c.relation ? `<br><span class="muted">${esc(c.relation)}</span>` : ''}</td>
      <td style="white-space:nowrap">${esc(full ? c.phone : maskPhone(c.phone))}${full && c.email ? `<br><span class="muted">${esc(c.email)}</span>` : ''}</td>
      <td style="white-space:nowrap">${full ? `<a class="act" href="tel:${esc(c.phone)}">Call</a> <a class="act wa" href="${waHref(n)}" target="_blank" rel="noopener">WhatsApp</a>${c.email ? ` <a class="act" href="mailto:${esc(c.email)}">Email</a>` : ''}` : ''}</td></tr>`,
    )
    .join('')}</tbody></table>
  ${full ? '' : '<p class="muted">Responders can see full numbers and call or WhatsApp contacts.</p>'}`;
}

function notesHtml(notes = [], action, canEdit) {
  return `<h2>Admin notes</h2>
  ${notes.length ? `<ul class="notes">${notes.map((n) => `<li>${esc(n.text)} <span class="muted">· ${esc(n.by || 'admin')} · ${esc(time(n.at))}</span></li>`).join('')}</ul>` : '<p class="muted">No notes yet.</p>'}
  ${canEdit ? `<form method="post" action="${action}"><textarea name="note" maxlength="1000" placeholder="e.g. Called contact, police informed at Ikeja division…" required></textarea><p><button>Add note</button></p></form>` : ''}`;
}

/** Route guard: 403 unless the logged-in admin has at least `role`. */
const requireRole = (role) => (_req, res, next) =>
  can(res.locals.user, role) ? next() : res.status(403).type('text').send(`This needs the ${ROLE_LABELS[role]} role.`);

function photosHtml(files = []) {
  if (!files.length) return '<p class="muted">No photos.</p>';
  return `<div class="grid">${files
    .map((p) => {
      const f = typeof p === 'string' ? { file: p } : p;
      return `<figure><a href="/media/${esc(f.file)}" target="_blank" rel="noopener"><img src="/media/${esc(f.file)}" alt="${esc(f.label || 'photo')}" loading="lazy"></a>
      ${f.label ? `<figcaption>${esc(f.label)} · ${esc(time(f.takenAt))}${f.location ? ` · <a href="${mapsUrl(f.location)}" target="_blank" rel="noopener">map</a>` : ''}</figcaption>` : ''}</figure>`;
    })
    .join('')}</div>`;
}

function rowLink(href) {
  return `class="link" onclick="location.href='${href}'"`;
}

// ---------- router ----------
export function adminRouter() {
  const r = express.Router();
  ensureBootstrapAdmin().catch((e) => console.error('[admin] bootstrap failed', e));
  r.use(express.urlencoded({ extended: false, limit: '20kb' }));

  r.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'X-Frame-Options': 'DENY',
      // 'same-origin', not 'no-referrer': with no-referrer, browsers send "Origin: null" on form
      // posts, which the origin check below would reject. Still sends nothing to other sites.
      'Referrer-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
    });
    if (!listAdmins().length) {
      return res
        .status(503)
        .type('text')
        .send(`Admin is not set up. Set ADMIN_EMAIL and ADMIN_PASSWORD (at least ${MIN_PASSWORD} characters) and restart to create the first admin account.`);
    }
    // Reject cross-site form posts (defence in depth on top of SameSite=Strict).
    if (req.method === 'POST' && req.headers.origin) {
      const origin = req.headers.origin.replace(/^https?:\/\//, '');
      if (origin !== req.get('host')) return res.status(403).send('Bad origin');
    }
    next();
  });

  // --- auth ---
  const loginPage = (res, error, email) =>
    res.type('html').send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>SafeNg Admin login</title>${iconLinks}<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1220;color:#f2f4f7;font:16px system-ui,sans-serif}
form{background:#121b2c;border:1px solid #2a3750;border-radius:14px;padding:28px;width:min(360px,90vw)}h1{display:flex;align-items:center;gap:10px;font-size:22px;letter-spacing:-.02em;margin:0 0 20px}h1 small{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#3ee6b5}
input,button{width:100%;font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #2a3750;background:#1a2538;color:#f2f4f7;margin-bottom:12px}
button{background:#3ee6b5;border-color:#3ee6b5;color:#0b1220;font-weight:700;cursor:pointer}.err{color:#fda29b;margin:0 0 12px}
label.remember{display:flex;align-items:center;gap:8px;margin:0 0 14px;font-size:14px;color:#98a2b3;cursor:pointer}label.remember input{width:auto;margin:0;accent-color:#3ee6b5}</style></head>
<body><form method="post" action="/admin/login"><h1>${markSvg(36)}safeng <small>Admin</small></h1>${error ? `<p class="err">${esc(error)}</p>` : ''}
<input type="email" name="email" placeholder="Email" autocomplete="username" value="${esc(email || '')}" ${email ? '' : 'autofocus'} required>
<input type="password" name="password" placeholder="Password" autocomplete="current-password" ${email ? 'autofocus' : ''} required>
<label class="remember"><input type="checkbox" name="remember" value="1"> Remember me for 30 days</label>
<button>Log in</button></form></body></html>`);

  r.get('/login', async (req, res) => ((await sessionUser(req)) ? res.redirect('/admin') : loginPage(res)));

  r.post('/login', async (req, res) => {
    const email = normEmail(req.body?.email);
    const password = String(req.body?.password || '');
    if (tooManyFailures(`ip:${req.ip}`, `email:${email}`)) {
      return loginPage(res.status(429), 'Too many attempts. Try again in 15 minutes.', email);
    }
    const user = findAdminByEmail(email);
    const ok = user && !user.disabled ? await verifyPassword(password, user.passwordHash) : (await burnTime(password), false);
    if (!ok) {
      recordFailure(`ip:${req.ip}`, `email:${email}`);
      await audit(null, 'login failed', email);
      return loginPage(res.status(401), 'Wrong email or password.', email);
    }
    failures.delete(`email:${email}`);
    await db.update('admins', user.id, (u) => void (u.lastLoginAt = Date.now()));
    const remember = req.body?.remember === '1';
    await startSession(req, res, user, { remember });
    await audit(user, 'logged in', '', remember ? 'remember me (30 days)' : '');
    res.redirect(user.mustChangePassword ? '/admin/account' : '/admin');
  });

  r.post('/logout', async (req, res) => {
    const user = await sessionUser(req);
    if (user) await audit(user, 'logged out');
    endSession(req, res);
    res.redirect('/admin/login');
  });

  r.use(async (req, res, next) => {
    const user = await sessionUser(req);
    if (!user) return res.redirect('/admin/login');
    res.locals.user = user;
    // New accounts and reset passwords must be changed before anything else.
    if (user.mustChangePassword && !req.path.startsWith('/account')) return res.redirect('/admin/account');
    next();
  });

  // --- overview ---
  r.get('/', (_req, res) => {
    const incidents = db.all('incidents');
    const reports = db.all('reports');
    const rides = db.all('rides');
    const active = incidents.filter((i) => !i.resolved);
    const since = (rows, ms) => rows.filter((x) => Date.now() - x.createdAt < ms).length;
    const fresh = reports.filter((x) => reportStatus(x) === 'new');
    const users = signedUpUsers();
    const visitors = listAppUsers().filter(isVisitor).length;
    const activeUsers = users.filter((u) => Date.now() - (u.lastSeenAt || 0) < 7 * DAY).length;
    const newToday = since(users, DAY);
    const verifiedUsers = users.filter((u) => u.email || u.google).length;
    const newWeek = since(users, 7 * DAY);

    page(res, {
      title: 'Overview',
      active: '/admin',
      refresh: 20,
      body: `<h1>Overview</h1>
      <div class="stats">
        <div class="stat ${active.length ? 'alert' : ''}"><span class="muted">Active SOS</span><b>${active.length}</b></div>
        <div class="stat"><span class="muted">SOS · last 24 h</span><b>${since(incidents, DAY)}</b></div>
        <div class="stat ${fresh.length ? 'alert' : ''}"><span class="muted">New reports</span><b>${fresh.length}</b></div>
        <div class="stat"><span class="muted">Reports · 7 days</span><b>${since(reports, 7 * DAY)}</b></div>
        <div class="stat"><span class="muted">Rides · last 24 h</span><b>${since(rides, DAY)}</b></div>
      </div>
      ${byTypeStats(incidents)}
      <h2>App users</h2>
      <div class="stats">
        <a class="stat" href="/admin/app-users" style="color:inherit;text-decoration:none"><span class="muted">Total users</span><b>${users.length}</b></a>
        <div class="stat"><span class="muted">Active · last 7 days</span><b>${activeUsers}</b></div>
        <a class="stat" href="/admin/app-users?filter=new" style="color:inherit;text-decoration:none"><span class="muted">New · last 24 h</span><b>${newToday}</b></a>
        <a class="stat" href="/admin/app-users?filter=new" style="color:inherit;text-decoration:none"><span class="muted">New · last 7 days</span><b>${newWeek}</b></a>
        <a class="stat" href="/admin/app-users?filter=downloaded" style="color:inherit;text-decoration:none"><span class="muted">Downloaded the app</span><b>${users.filter(downloaded).length}</b></a>
        <a class="stat" href="/admin/app-users?filter=unfinished" style="color:inherit;text-decoration:none"><span class="muted">Setup not finished</span><b>${users.filter((u) => !setupDone(u)).length}</b></a>
        <a class="stat" href="/admin/app-users?filter=visitors" style="color:inherit;text-decoration:none"><span class="muted">Opened, not signed up</span><b>${visitors}</b></a>
        <a class="stat" href="/admin/app-users?filter=verified" style="color:inherit;text-decoration:none"><span class="muted">Verified email</span><b>${verifiedUsers}</b></a>
      </div>
      <h2>Plans</h2>
      <div class="stats">
        <a class="stat" href="/admin/app-users?filter=silver" style="color:inherit;text-decoration:none"><span class="muted">Silver (${naira(prices().silver)})</span><b>${users.filter((u) => planOf(u).plan === 'silver').length}</b></a>
        <a class="stat" href="/admin/app-users?filter=gold" style="color:inherit;text-decoration:none"><span class="muted">Gold (${naira(prices().gold)})</span><b>${users.filter((u) => planOf(u).plan === 'gold').length}</b></a>
        <a class="stat" href="/admin/payments" style="color:inherit;text-decoration:none"><span class="muted">Paid · this month</span><b>${naira(allPayments().filter((p) => p.at >= monthStart()).reduce((n, p) => n + p.amount, 0))}</b></a>
      </div>
      <h2>🚨 Active SOS (${active.length})</h2>
      ${active.length ? incidentTable(active) : '<p class="muted">No active SOS right now. This page refreshes every 20 seconds.</p>'}
      <h2>Latest crime reports</h2>
      ${reports.length ? reportTable(reports.slice(0, 8)) : '<p class="muted">No reports yet.</p>'}`,
    });
  });

  // --- incidents ---
  function byTypeStats(incidents) {
    const recent = incidents.filter((i) => Date.now() - i.createdAt < 30 * DAY);
    if (!recent.length) return '';
    const counts = recent.reduce((m, i) => ((m[i.type || 'none'] = (m[i.type || 'none'] || 0) + 1), m), {});
    return `<h2>SOS by type · last 30 days</h2><div class="stats">${Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `<a class="stat" href="/admin/incidents?type=${esc(k)}" style="color:inherit;text-decoration:none"><span class="muted">${esc(EMERGENCY_TYPES[k] || 'Type not given')}</span><b>${n}</b></a>`)
      .join('')}</div>`;
  }

  function incidentTable(rows) {
    return `<table><thead><tr><th>Started</th><th>Person</th><th>Emergency</th><th>Last location</th><th>Clips</th><th>Status</th></tr></thead><tbody>
    ${rows
      .map((i) => {
        const l = lastLoc(i);
        return `<tr ${rowLink(`/admin/incidents/${esc(i.id)}`)}><td>${esc(time(i.createdAt))}<br><span class="muted">${ago(i.createdAt)}</span></td>
        <td>${esc(i.name)} ${paidBadge(i.userId)}${genderLabel(i.gender) ? `<br><span class="muted">${esc(genderLabel(i.gender))}</span>` : ''}</td>
        <td>${typeBadge(i)}<br><span class="muted">${esc(CONTEXTS[i.context] || '')}</span></td><td>${place(l)}${l ? `<br><span class="muted">updated ${ago(l.at)}</span>` : ''}</td>
        <td>${i.audio.length}</td><td>${incidentBadge(i)}</td></tr>`;
      })
      .join('')}</tbody></table>`;
  }

  r.get('/incidents', (req, res) => {
    const status = ['active', 'resolved'].includes(req.query.status) ? req.query.status : 'all';
    let rows = db.all('incidents');
    if (status === 'active') rows = rows.filter((i) => !i.resolved);
    if (status === 'resolved') rows = rows.filter((i) => i.resolved);
    const type = req.query.type === 'none' || EMERGENCY_TYPES[req.query.type] ? req.query.type : '';
    if (type) rows = rows.filter((i) => (i.type || 'none') === type);
    const qs = (st, ty) => `?status=${st}${ty ? `&type=${encodeURIComponent(ty)}` : ''}`;
    const f = (s, label) => `<a href="${qs(s, type)}" class="${status === s ? 'on' : ''}">${label}</a>`;
    const tf = (t, label) => `<a href="${qs(status, t)}" class="${type === t ? 'on' : ''}">${esc(label)}</a>`;
    page(res, {
      title: 'SOS incidents',
      active: '/admin/incidents',
      refresh: status === 'active' ? 20 : undefined,
      body: `<h1>SOS incidents</h1>
      <div class="filters">${tf('', 'All types')}${Object.entries(EMERGENCY_TYPES).map(([k, v]) => tf(k, v)).join('')}${tf('none', 'Type not given')}</div>
      <div class="filters">${f('all', 'All')}${f('active', 'Active')}${f('resolved', 'Resolved')}<span class="muted">${rows.length} shown${rows.length > 300 ? ' (latest 300)' : ''}</span></div>
      ${rows.length ? incidentTable(rows.slice(0, 300)) : '<p class="muted">None.</p>'}`,
    });
  });

  r.get('/incidents/:id', (req, res) => {
    const user = res.locals.user;
    const i = db.get('incidents', req.params.id);
    if (!i) return res.status(404).send('Not found');
    const l = lastLoc(i);
    const ride = i.rideId && db.get('rides', i.rideId);
    const watch = i.watchId && db.get('watches', i.watchId);
    page(res, {
      title: `SOS: ${i.name}`,
      active: '/admin/incidents',
      refresh: i.resolved ? undefined : 20,
      body: `<p><a href="/admin/incidents">← All incidents</a></p>
      <h1>SOS: ${esc(i.name)} ${incidentBadge(i)} ${paidBadge(i.userId)}</h1>
      <p><b>Emergency:</b> ${typeBadge(i)}${i.typeAt ? ` <span class="muted">set ${esc(time(i.typeAt))}</span>` : ''} · <b>Where from:</b> ${esc(CONTEXTS[i.context] || 'Anytime SOS')}${genderLabel(i.gender) ? ` · <b>Gender:</b> ${esc(genderLabel(i.gender))}` : ''}</p>
      ${watch ? `<p><b>Safety watch:</b> ${esc(WATCH_SITUATIONS[watch.situation] || 'Other')}${watch.note ? `: ${esc(watch.note)}` : ''} <span class="muted">· started ${esc(time(watch.createdAt))}${watch.deadline ? ` · check-in due ${esc(time(watch.deadline))}` : ''}${watch.checkIns?.length ? ` · ${watch.checkIns.length} check-ins` : ''}</span></p>` : ''}
      <p class="muted">Started ${esc(time(i.createdAt))} (${ago(i.createdAt)})${i.resolvedAt ? ` · ended ${esc(time(i.resolvedAt))}` : ''} · <a href="/i/${esc(i.id)}" target="_blank" rel="noopener">contacts' view</a></p>
      <div class="two">
        <div class="card"><h2 style="margin-top:0">Last known location</h2>
          <p>${place(l)}${l?.accuracy ? ` <span class="muted">±${Math.round(l.accuracy)} m</span>` : ''}<br>${l ? `<span class="muted">Updated ${esc(time(l.at))}</span>` : ''}</p>
          ${l ? `<a href="${mapsUrl(l)}" target="_blank" rel="noopener">Open in Google Maps</a>` : ''}
          <h2>Emergency contacts</h2>
          ${(() => {
            const na = db.get('nearbyAlerts', i.id);
            if (!na) return '';
            const views = na.photoViews.map((v) => `${esc(v.email || v.userId)} (${v.km} km away, ${ago(v.at)})`).join(', ');
            return `<p class="muted"><b>Nearby helpers alerted:</b> ${Object.keys(na.tokens).length} within 5 km${views ? ` · <b>Car photos viewed by:</b> ${views}` : ' · no one has viewed the car photos'}</p>`;
          })()}
          ${i.texted !== undefined ? `<p class="muted">Alert sent: ${i.texted} by text · ${i.emailed || 0} by email${!i.texted && !i.emailed ? ' · <b>nobody was reached automatically: WhatsApp or call them</b>' : ''}</p>` : ''}
          ${contactsTable(incidentContacts(i), user, (n) => `/admin/incidents/${esc(i.id)}/whatsapp/${n}`)}
        </div>
        <div class="card"><h2 style="margin-top:0">Nearest police stations</h2>
          ${i.stations?.length ? `<ol>${i.stations.map((s) => `<li>${esc(s.name)} · ${esc(s.distanceKm)} km ${s.phone ? `· <a href="tel:${esc(s.phone)}">${esc(s.phone)}</a>` : ''} · <a href="${mapsUrl(s)}" target="_blank" rel="noopener">map</a></li>`).join('')}</ol>` : `<p class="muted">None found nearby.</p>${l ? `<p>📍 <a href="${policeSearchUrl(l)}" target="_blank" rel="noopener"><b>Search for police near ${esc(i.name)}'s live location on Google Maps</b></a><br><span class="muted">Uses their latest position (${esc(time(l.at))}). Reload this page to search from where they are now.</span></p>` : ''}`}
          ${!i.resolved && can(user, 'responder') ? `<h2>Close incident</h2><p class="muted">Use for false alarms or when the person is confirmed safe. Contacts are not texted.</p>
          <form method="post" action="/admin/incidents/${esc(i.id)}/close" onsubmit="return confirm('Close this SOS?')"><button class="danger">Close incident</button></form>` : ''}
        </div>
      </div>
      <h2>Recordings (${i.audio.length}${i.audio.some((a) => a.video) ? ', video with sound' : ''})</h2>
      ${i.audio.length ? `<ol>${i.audio.map((a) => `<li><span class="muted">${esc(time(a.at))}${a.video ? ' · 🎥 video' : ' · 🎙️ audio'}</span><br>${mediaPlayer(a)} <a href="/media/${esc(a.file)}" download class="muted">Download</a></li>`).join('')}</ol>` : '<p class="muted">No clips yet.</p>'}
      ${ride ? `<h2>Vehicle photos (ride ${ride.plate ? `· plate <b>${esc(ride.plate)}</b>` : ''})</h2>${photosHtml(ride.photos)}` : ''}
      ${watch?.photos?.length ? `<h2>Safety watch photos (${watch.photos.length})</h2>${photosHtml(watch.photos.map((p) => ({ ...p, label: [WATCH_PHOTO_KINDS[p.kind] || 'Photo', p.caption].filter(Boolean).join(': ') })))}` : ''}
      <h2>Location history (${i.locations.length})</h2>
      ${i.locations.length ? `<table><thead><tr><th>Time</th><th>Location</th></tr></thead><tbody>${i.locations
        .slice()
        .reverse()
        .map((p) => `<tr><td>${esc(time(p.at))}</td><td><a href="${mapsUrl(p)}" target="_blank" rel="noopener">${place(p)}</a></td></tr>`)
        .join('')}</tbody></table>` : '<p class="muted">No location received.</p>'}
      ${notesHtml(i.notes, `/admin/incidents/${esc(i.id)}/note`, can(user, 'responder'))}`,
    });
  });

  // WhatsApp a contact with a prefilled message. Goes through here so the activity log records who reached out.
  r.get('/incidents/:id/whatsapp/:n', requireRole('responder'), async (req, res) => {
    const i = db.get('incidents', req.params.id);
    const c = i && incidentContacts(i)[Number(req.params.n)];
    if (!c) return res.status(404).send('Not found');
    const base = PUBLIC_BASE || `${req.protocol}://${req.get('host')}`;
    const what =
      i.type === 'missed_checkin'
        ? `missed a safety check-in on SafeNg at ${time(i.createdAt)}`
        : `raised an SOS on SafeNg at ${time(i.createdAt)}${i.type ? ` (${EMERGENCY_TYPES[i.type]})` : ''}`;
    const { t } = smsFor({});
    const last = lastLoc(i);
    const emergency = i.emergency || '112';
    const police = [...policeLines(t, i, last, emergency), t('emergency', { number: emergency })].join('\n');
    const text = `Hello${c.name ? ` ${c.name}` : ''}, this is the SafeNg safety team. ${i.name} listed you as an emergency contact and ${what}. Are you able to reach them, or do you know where they are? Live updates: ${base}/i/${i.id}\n\n${police}`;
    await audit(res.locals.user, 'opened WhatsApp to SOS contact', `incident ${i.id}`, `${c.name || 'contact'} ${c.phone}`);
    res.redirect(`https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(text)}`);
  });

  r.get('/app-users/:id/whatsapp/:n', requireRole('responder'), async (req, res) => {
    const u = db.get('users', req.params.id);
    const c = u?.backup?.contacts?.[Number(req.params.n)];
    if (!c) return res.status(404).send('Not found');
    const text = `Hello ${c.name}, this is the SafeNg safety team. ${u.name || 'A SafeNg user'} listed you as an emergency contact.`;
    await audit(res.locals.user, 'opened WhatsApp to user contact', `user ${u.id}`, `${c.name} ${c.phone}`);
    res.redirect(`https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(text)}`);
  });

  r.post('/incidents/:id/note', requireRole('responder'), async (req, res) => {
    const text = String(req.body.note || '').trim().slice(0, 1000);
    const by = res.locals.user.name;
    if (text && (await db.update('incidents', req.params.id, (i) => void (i.notes = [...(i.notes || []), { at: Date.now(), text, by }])))) {
      await audit(res.locals.user, 'added SOS note', `incident ${req.params.id}`, text);
    }
    res.redirect(`/admin/incidents/${encodeURIComponent(req.params.id)}`);
  });

  r.post('/incidents/:id/close', requireRole('responder'), async (req, res) => {
    let closed = false;
    await db.update('incidents', req.params.id, (i) => {
      if (i.resolved) return;
      i.resolved = true;
      i.resolvedAt = Date.now();
      i.closedBy = 'admin';
      i.closedByName = res.locals.user.name;
      closed = true;
    });
    if (closed) await audit(res.locals.user, 'closed SOS', `incident ${req.params.id}`);
    res.redirect(`/admin/incidents/${encodeURIComponent(req.params.id)}`);
  });

  // --- reports ---
  function reportTable(rows) {
    return `<table><thead><tr><th>Received</th><th>Category</th><th>Location</th><th>Evidence</th><th>Status</th></tr></thead><tbody>
    ${rows
      .map(
        (x) => `<tr ${rowLink(`/admin/reports/${esc(x.id)}`)}><td>${esc(time(x.createdAt))}<br><span class="muted">${ago(x.createdAt)}</span></td>
        <td><b>${esc(x.category || 'Other')}</b><br><span class="muted">${esc((x.description || '').slice(0, 80))}${(x.description || '').length > 80 ? '…' : ''}</span></td>
        <td>${place(x.location)}</td>
        <td>${x.photos?.[0] ? `<img class="thumb" src="/media/${esc(x.photos[0])}" alt="">` : ''} ${x.photos?.length || 0} 📷 ${x.audio ? '· 🎙️' : ''}</td>
        <td>${statusBadge(reportStatus(x))}</td></tr>`,
      )
      .join('')}</tbody></table>`;
  }

  r.get('/reports', (req, res) => {
    const status = REPORT_STATUSES[req.query.status] ? req.query.status : 'all';
    const all = db.all('reports');
    const categories = [...new Set(all.map((x) => x.category).filter(Boolean))].sort();
    const category = categories.includes(req.query.category) ? req.query.category : '';
    let rows = all;
    if (status !== 'all') rows = rows.filter((x) => reportStatus(x) === status);
    if (category) rows = rows.filter((x) => x.category === category);
    const q = (s, c) => `?status=${encodeURIComponent(s)}${c ? `&category=${encodeURIComponent(c)}` : ''}`;
    page(res, {
      title: 'Crime reports',
      active: '/admin/reports',
      body: `<h1>Crime reports</h1>
      <div class="filters">${[['all', 'All'], ...Object.entries(REPORT_STATUSES)]
        .map(([s, label]) => `<a href="${q(s, category)}" class="${status === s ? 'on' : ''}">${esc(label)} (${s === 'all' ? all.length : all.filter((x) => reportStatus(x) === s).length})</a>`)
        .join('')}</div>
      <form class="filters" method="get"><input type="hidden" name="status" value="${esc(status)}">
        <select name="category" onchange="this.form.submit()"><option value="">All categories</option>${categories.map((c) => `<option ${c === category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        ${can(res.locals.user, 'responder') ? '<a href="/admin/reports.csv">⬇ Export CSV</a>' : ''}<span class="muted">${rows.length} shown${rows.length > 300 ? ' (latest 300)' : ''}</span></form>
      ${rows.length ? reportTable(rows.slice(0, 300)) : '<p class="muted">No reports match.</p>'}`,
    });
  });

  r.get('/reports.csv', requireRole('responder'), async (_req, res) => {
    await audit(res.locals.user, 'exported reports CSV');
    // Prefix cells that a spreadsheet would treat as a formula (CSV injection).
    const cell = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const header = ['id', 'received', 'occurred', 'category', 'status', 'description', 'address', 'lat', 'lng', 'reporter', 'photos', 'audio'];
    const lines = db.all('reports').map((x) =>
      [
        x.id,
        new Date(x.createdAt).toISOString(),
        x.occurredAt ? new Date(x.occurredAt).toISOString() : '',
        x.category,
        REPORT_STATUSES[reportStatus(x)],
        x.description,
        x.location?.address,
        x.location?.lat,
        x.location?.lng,
        x.anonymous ? 'Anonymous' : x.reporter,
        x.photos?.length || 0,
        x.audio ? 'yes' : 'no',
      ]
        .map(cell)
        .join(','),
    );
    res.type('text/csv').attachment(`safeng-reports-${new Date().toISOString().slice(0, 10)}.csv`).send([header.join(','), ...lines].join('\r\n'));
  });

  r.get('/reports/:id', (req, res) => {
    const user = res.locals.user;
    const x = db.get('reports', req.params.id);
    if (!x) return res.status(404).send('Not found');
    const s = reportStatus(x);
    page(res, {
      title: `Report: ${x.category}`,
      active: '/admin/reports',
      body: `<p><a href="/admin/reports">← All reports</a></p>
      <h1>${esc(x.category || 'Report')} ${statusBadge(s)}</h1>
      <div class="two">
        <div class="card">
          <p><b>When:</b> ${esc(time(x.occurredAt))}<br><b>Received:</b> ${esc(time(x.createdAt))}<br>
          <b>Reporter:</b> ${x.anonymous ? '<span class="muted">Anonymous</span>' : esc(x.reporter || '—')}</p>
          <p><b>Where:</b> ${place(x.location)} ${x.location ? `· <a href="${mapsUrl(x.location)}" target="_blank" rel="noopener">map</a>` : ''}</p>
          <p style="white-space:pre-wrap">${x.description ? esc(x.description) : '<span class="muted">No description.</span>'}</p>
        </div>
        <div class="card"><h2 style="margin-top:0">Status</h2>
          ${can(user, 'responder') ? `<form class="inline" method="post" action="/admin/reports/${esc(x.id)}/status">
            <select name="status">${Object.entries(REPORT_STATUSES).map(([k, v]) => `<option value="${k}" ${k === s ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
            <button>Update</button></form>` : ''}
          ${x.statusHistory?.length ? `<ul class="notes">${x.statusHistory.map((h) => `<li>${esc(REPORT_STATUSES[h.status])} <span class="muted">· ${esc(h.by || 'admin')} · ${esc(time(h.at))}</span></li>`).join('')}</ul>` : ''}
        </div>
      </div>
      <h2>Photos (${x.photos?.length || 0})</h2>${photosHtml(x.photos)}
      <h2>Audio</h2>${x.audio ? `<audio controls preload="none" src="/media/${esc(x.audio)}"></audio> <a href="/media/${esc(x.audio)}" download class="muted">Download</a>` : '<p class="muted">No audio.</p>'}
      ${notesHtml(x.notes, `/admin/reports/${esc(x.id)}/note`, can(user, 'responder'))}`,
    });
  });

  r.post('/reports/:id/status', requireRole('responder'), async (req, res) => {
    const status = req.body.status;
    if (REPORT_STATUSES[status]) {
      let changed = false;
      await db.update('reports', req.params.id, (x) => {
        if (reportStatus(x) === status) return;
        x.status = status;
        x.statusHistory = [...(x.statusHistory || []), { at: Date.now(), status, by: res.locals.user.name }];
        changed = true;
      });
      if (changed) await audit(res.locals.user, 'changed report status', `report ${req.params.id}`, REPORT_STATUSES[status]);
    }
    res.redirect(`/admin/reports/${encodeURIComponent(req.params.id)}`);
  });

  r.post('/reports/:id/note', requireRole('responder'), async (req, res) => {
    const text = String(req.body.note || '').trim().slice(0, 1000);
    const by = res.locals.user.name;
    if (text && (await db.update('reports', req.params.id, (x) => void (x.notes = [...(x.notes || []), { at: Date.now(), text, by }])))) {
      await audit(res.locals.user, 'added report note', `report ${req.params.id}`, text);
    }
    res.redirect(`/admin/reports/${encodeURIComponent(req.params.id)}`);
  });

  // --- app users ---
  r.get('/app-users', (req, res) => {
    const user = res.locals.user;
    const q = String(req.query.q || '').trim().toLowerCase().slice(0, 80);
    const filter = ['visitors', 'new', 'downloaded', 'unfinished', 'verified', 'anonymous', 'active', 'paid', 'silver', 'gold'].includes(req.query.filter) ? req.query.filter : 'all';
    const emailOf = (u) => u.email || u.google?.email;
    const all = signedUpUsers();
    let rows = filter === 'visitors' ? listAppUsers().filter(isVisitor) : all;
    if (filter === 'new') rows = rows.filter((u) => Date.now() - (u.createdAt || 0) < 7 * DAY);
    if (filter === 'downloaded') rows = rows.filter(downloaded);
    if (filter === 'unfinished') rows = rows.filter((u) => !setupDone(u));
    if (filter === 'verified') rows = rows.filter((u) => emailOf(u));
    if (filter === 'anonymous') rows = rows.filter((u) => !emailOf(u));
    if (filter === 'active') rows = rows.filter((u) => Date.now() - (u.lastSeenAt || 0) < 7 * DAY);
    if (filter === 'paid') rows = rows.filter((u) => planOf(u).plan !== 'free');
    if (filter === 'silver' || filter === 'gold') rows = rows.filter((u) => planOf(u).plan === filter);
    if (q) rows = rows.filter((u) => [u.name, u.google?.name, u.payCode, can(user, 'responder') ? emailOf(u) : '', can(user, 'responder') ? u.phone : ''].some((v) => v && v.toLowerCase().includes(q)));
    const sosCount = {};
    for (const i of db.all('incidents')) if (i.userId) sosCount[i.userId] = (sosCount[i.userId] || 0) + 1;
    const byPlatform = all.reduce((m, u) => ((m[u.platform || 'unknown'] = (m[u.platform || 'unknown'] || 0) + 1), m), {});
    const f = (k, label) => `<a href="?filter=${k}${q ? `&q=${encodeURIComponent(q)}` : ''}" class="${filter === k ? 'on' : ''}">${label}</a>`;
    page(res, {
      title: 'App users',
      active: '/admin/app-users',
      body: `<h1>App users</h1>
      <div class="stats" style="margin-bottom:16px">
        <div class="stat"><span class="muted">Total</span><b>${all.length}</b></div>
        ${Object.entries(byPlatform)
          .sort((a, b) => b[1] - a[1])
          .map(([k, n]) => `<div class="stat"><span class="muted">${esc(PLATFORM_LABELS[k] || k)}</span><b>${n}</b></div>`)
          .join('')}
      </div>
      <form class="filters" method="get">${f('all', 'All')}${f('new', 'New 7 days')}${f('downloaded', 'Downloaded app')}${f('unfinished', 'Setup not finished')}${f('active', 'Active 7 days')}${f('verified', 'Verified email')}${f('anonymous', 'Not verified')}${f('paid', 'Paid')}${f('silver', 'Silver')}${f('gold', 'Gold')}${f('visitors', 'Opened, not signed up')}
        <input type="hidden" name="filter" value="${esc(filter)}"><input name="q" value="${esc(q)}" placeholder="Search name, payment code${can(user, 'responder') ? ', email or phone' : ''}">
        <span class="muted">${rows.length} shown${rows.length > 500 ? ' (latest 500)' : ''}</span></form>
      ${rows.length ? `<table><thead><tr><th>User</th><th>Plan</th><th>Gender</th><th>Verified email</th><th>Phone</th><th>Platform</th><th>Downloaded</th><th>Joined</th><th>Last active</th><th>Contacts</th><th>SOS</th></tr></thead><tbody>
      ${rows
        .slice(0, 500)
        .map(
          (u) => `<tr ${rowLink(`/admin/app-users/${esc(u.id)}`)}><td><b>${esc(u.name || u.google?.name || (isVisitor(u) ? 'Visitor' : 'No name given'))}</b>${isVisitor(u) ? '' : setupBadge(u)}${u.payCode ? `<br><span class="muted">${esc(u.payCode)}</span>` : ''}</td>
          <td>${planBadge(u)}</td>
          <td>${esc(GENDERS[u.gender] || '—')}</td>
          <td>${emailOf(u) ? esc(can(user, 'responder') ? emailOf(u) : maskEmail(emailOf(u))) : '<span class="muted">—</span>'}</td>
          <td>${u.phone ? esc(can(user, 'responder') ? u.phone : maskPhone(u.phone)) : '<span class="muted">—</span>'}</td>
          <td>${esc(PLATFORM_LABELS[u.platform] || 'Unknown')}</td><td>${downloaded(u) ? '<span class="badge b-green">yes</span>' : '<span class="muted">browser</span>'}</td><td>${esc(time(u.createdAt))}</td>
          <td>${u.lastSeenAt ? ago(u.lastSeenAt) : '—'}</td><td>${u.contactsCount ?? '—'}</td>
          <td>${sosCount[u.id] ? `<span class="badge b-red">${sosCount[u.id]}</span>` : '0'}</td></tr>`,
        )
        .join('')}</tbody></table>` : '<p class="muted">No users match.</p>'}
      <p class="muted">Users have signed up: the app asks for a name, phone number and verified email before anything opens. "Setup not finished" means they still have to add SOS contacts and a code word. People who only opened SafeNg are under "Opened, not signed up". "Downloaded" means they opened it from the icon on their home screen or use the Android/iPhone app; "browser" means they have only used the website so far. Verifying the same email on a new phone merges it into the same user. Newest first.</p>`,
    });
  });

  r.get('/app-users/:id', (req, res) => {
    const user = res.locals.user;
    const u = db.get('users', req.params.id);
    if (!u || u.mergedInto) return res.status(404).send('Not found');
    const incidents = db.all('incidents').filter((i) => i.userId === u.id);
    const rides = db.all('rides').filter((x) => x.userId === u.id);
    const reports = db.all('reports').filter((x) => x.userId === u.id && !x.anonymous);
    const full = can(user, 'responder');
    page(res, {
      title: u.name || 'App user',
      active: '/admin/app-users',
      body: `<p><a href="/admin/app-users">← App users</a></p>
      <h1>${esc(u.name || u.google?.name || 'Unnamed user')}</h1>
      <div class="two"><div class="card">
        <p><b>Email:</b> ${u.email || u.google ? `${esc(full ? u.email || u.google.email : maskEmail(u.email || u.google.email))} <span class="badge b-green">verified${u.google ? ' · Google' : ''}</span>` : '<span class="muted">Not verified</span>'}<br>
        <b>Phone:</b> ${u.phone ? `${esc(full ? u.phone : maskPhone(u.phone))}${full ? ` · <a href="https://wa.me/${esc(u.phone.slice(1))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}` : '<span class="muted">Not given yet</span>'}<br>
        <b>Gender:</b> ${esc(GENDERS[u.gender] || 'Not given')}<br>
        <b>Platform:</b> ${esc(PLATFORM_LABELS[u.platform] || 'Unknown')}${u.appVersion ? ` · v${esc(u.appVersion)}` : ''}<br>
        <b>Downloaded the app:</b> ${downloaded(u) ? (u.installedAt ? `yes, first opened from the home screen ${esc(time(u.installedAt))}` : 'yes (Android/iPhone app)') : 'not yet, website only'}<br>
        <b>Setup:</b> ${setupDone(u) ? `finished${u.setupAt ? ` ${esc(time(u.setupAt))}` : ''}` : 'not finished yet'}<br>
        <b>Joined:</b> ${esc(time(u.createdAt))}<br><b>Last active:</b> ${u.lastSeenAt ? `${esc(time(u.lastSeenAt))} (${ago(u.lastSeenAt)})` : '—'}<br>
        <b>Devices:</b> ${u.installIds?.length || 0} · <b>SOS contacts:</b> ${u.contactsCount ?? '—'}${u.nearby?.on ? ` · <b>Nearby helper:</b> yes (location ${u.nearby.at ? ago(u.nearby.at) : 'not yet'}${u.nearby.subs?.length ? ', notifications on' : ''})` : ''}${(() => { const t = db.get('sosTests', u.id); return t?.last ? ` · <b>Test SOS:</b> ${t.sends.length} sent, last ${ago(t.last.at)} (reached ${t.last.reached}/${t.last.contacts})` : ''; })()}</p>
        ${u.backup ? `<p class="muted">Contacts backed up ${esc(time(u.backup.at))}.</p>` : ''}
      </div><div class="card">
        ${full && u.backup?.contacts?.length ? `<h2 style="margin-top:0">SOS contacts</h2>${contactsTable(u.backup.contacts, user, (n) => `/admin/app-users/${esc(u.id)}/whatsapp/${n}`)}` : '<p class="muted">Contact details are only kept for users who verify their email' + (full ? '.' : ', and are visible to Responders.') + '</p>'}
      </div></div>
      ${planCard(u, user)}
      <h2>SOS incidents (${incidents.length})</h2>
      ${incidents.length ? `<ul>${incidents.map((i) => `<li><a href="/admin/incidents/${esc(i.id)}">${esc(time(i.createdAt))}</a> ${typeBadge(i)} ${incidentBadge(i)}</li>`).join('')}</ul>` : '<p class="muted">None.</p>'}
      <h2>Rides (${rides.length})</h2>
      ${rides.length ? `<ul>${rides.map((x) => `<li><a href="/admin/rides/${esc(x.id)}">${esc(time(x.createdAt))}</a>${x.plate ? ` · ${esc(x.plate)}` : ''}</li>`).join('')}</ul>` : '<p class="muted">None.</p>'}
      <h2>Crime reports (${reports.length})</h2>
      ${reports.length ? `<ul>${reports.map((x) => `<li><a href="/admin/reports/${esc(x.id)}">${esc(time(x.createdAt))}</a> · ${esc(x.category)} ${statusBadge(reportStatus(x))}</li>`).join('')}</ul>` : '<p class="muted">None (anonymous reports are never linked).</p>'}
      ${can(user, 'super') ? `<h2>Delete this user</h2><div class="card">
        <p class="muted">Removes their account: name, email, phone, plan and payment history, backed-up contacts and nearby-helper settings. Their SOS alerts, rides, watches and reports stay as safety records but are no longer linked to them. If they open the app again they will have to sign up from scratch. This cannot be undone.</p>
        <form method="post" action="/admin/app-users/${esc(u.id)}/delete" onsubmit="return prompt('Type DELETE to delete ${esc(jsq(u.name || 'this user'))} for good.') === 'DELETE'"><button class="danger">Delete user</button></form>
      </div>` : ''}`,
    });
  });

  // Only a Super admin can delete an app user. Safety records stay, unlinked.
  r.post('/app-users/:id/delete', requireRole('super'), async (req, res) => {
    const u = db.get('users', req.params.id);
    if (!u) return res.status(404).send('Not found');
    // The account plus any older accounts that were merged into it (other phones).
    const ids = new Set([u.id, ...db.all('users').filter((x) => x.mergedInto === u.id).map((x) => x.id)]);
    for (const table of ['incidents', 'rides', 'watches', 'reports', 'gameIdeas', 'donations']) {
      for (const row of db.all(table)) if (ids.has(row.userId)) await db.update(table, row.id, (x) => void delete x.userId);
    }
    for (const m of db.all('users')) if (ids.has(m.familyOf)) await db.update('users', m.id, (x) => void delete x.familyOf);
    await db.removeMany('sosTests', [...ids].filter((id) => db.get('sosTests', id)));
    await db.removeMany('users', [...ids]);
    await audit(res.locals.user, 'deleted app user', u.payCode || u.id, `${u.name || 'Unnamed'}${u.email || u.google?.email ? ` · ${maskEmail(u.email || u.google.email)}` : ''}`);
    res.redirect('/admin/app-users?ok=' + encodeURIComponent(`${u.name || 'The user'} was deleted.`));
  });

  // --- plans & payments (paid by bank transfer, recorded here by an Admin) ---
  function planCard(u, viewer) {
    const p = planOf(u);
    const owner = p.via ? db.get('users', p.via) : null;
    const members = listAppUsers().filter((m) => m.familyOf === u.id);
    const payments = [...(u.payments || [])].sort((a, b) => b.at - a.at);
    const isAdmin = can(viewer, 'admin');
    const pr = prices();
    const option = (k) => `<option value="${k}">${PLANS[k].name} · ${naira(pr[k])}/month · ${naira(pr.yearly[k])}/year</option>`;
    return `<div class="card">
      <h2 style="margin-top:0">Plan ${planBadge(u, true)}</h2>
      <p><b>Payment code:</b> <code>${esc(u.payCode || '—')}</code> <span class="muted">(they quote this in their bank transfer)</span>
      ${owner ? `<br>Covered by <a href="/admin/app-users/${esc(owner.id)}">${esc(owner.name || 'a Gold member')}</a>'s Gold plan.` : ''}</p>
      ${payments.length ? `<table><thead><tr><th>Paid</th><th>Plan</th><th>Amount</th><th>Covers</th><th>Reference</th><th>Recorded by</th></tr></thead><tbody>${payments
        .map((x) => `<tr><td>${esc(time(x.at))}</td><td>${esc(PLANS[x.plan]?.name || x.plan)} × ${x.months}</td><td>${naira(x.amount)}</td>
          <td>${esc(new Date(x.from).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos' }))} – ${esc(new Date(x.to).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos' }))}</td>
          <td>${esc(x.ref || '')}${x.note ? `<br><span class="muted">${esc(x.note)}</span>` : ''}</td><td>${esc(x.by || '')}</td></tr>`)
        .join('')}</tbody></table>` : '<p class="muted">No payments recorded.</p>'}
      ${isAdmin ? `<h2>Record a payment</h2>
      <form method="post" action="/admin/app-users/${esc(u.id)}/payment" class="inline">
        <select name="plan">${option('silver')}${option('gold')}</select>
        <select name="months">${[1, 3, 6, 12].map((m) => `<option value="${m}">${m === 12 ? `1 year (${pr.yearlyDiscount}% off)` : `${m} month${m > 1 ? 's' : ''}`}</option>`).join('')}</select>
        <input name="amount" inputmode="numeric" placeholder="Amount ₦ (blank = full price)">
        <input name="ref" placeholder="Bank reference" maxlength="80">
        <input name="note" placeholder="Note (optional)" maxlength="200">
        <button>Record payment</button>
      </form>
      <p class="muted">Paying again for the same plan adds the months after the current end date. Changing plan starts the new plan today.</p>
      ${planOf(u).plan !== 'free' && !p.via ? `<form method="post" action="/admin/app-users/${esc(u.id)}/plan-end" onsubmit="return confirm('End this plan now? The user goes back to Free.')"><button class="plain">End plan now</button></form>` : ''}` : ''}
      ${p.plan === 'gold' && !p.via ? `<h2>Family members (${members.length}/${FAMILY_EXTRA})</h2>
        ${members.length ? `<ul>${members.map((m) => `<li><a href="/admin/app-users/${esc(m.id)}">${esc(m.name || 'Unnamed')}</a> <span class="muted">${esc(m.payCode || '')}</span>
          ${isAdmin ? `<form method="post" action="/admin/app-users/${esc(u.id)}/family/remove" style="display:inline"><input type="hidden" name="member" value="${esc(m.id)}"><button class="plain">Remove</button></form>` : ''}</li>`).join('')}</ul>` : '<p class="muted">None yet. Gold covers up to 3 family members.</p>'}
        ${isAdmin && members.length < FAMILY_EXTRA ? `<form method="post" action="/admin/app-users/${esc(u.id)}/family" class="inline"><input name="code" placeholder="Family member's payment code (SG…)" maxlength="12"><button>Add family member</button></form>` : ''}` : ''}
    </div>`;
  }

  r.post('/app-users/:id/payment', requireRole('admin'), async (req, res) => {
    const u = db.get('users', req.params.id);
    if (!u || u.mergedInto) return res.status(404).send('Not found');
    const back = `/admin/app-users/${u.id}`;
    const plan = ['silver', 'gold'].includes(req.body.plan) ? req.body.plan : null;
    const months = [1, 3, 6, 12].includes(Number(req.body.months)) ? Number(req.body.months) : null;
    if (!plan || !months) return res.redirect(`${back}?err=${encodeURIComponent('Choose a plan and number of months.')}`);
    const raw = String(req.body.amount || '').replace(/[^\d.]/g, '');
    const amount = raw ? Math.round(Number(raw)) : priceFor(plan, months);
    if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000) return res.redirect(`${back}?err=${encodeURIComponent('Enter the amount in naira, e.g. 2000.')}`);
    const now = Date.now();
    // Same plan still running: add on after it. Otherwise the new plan starts today.
    const from = u.plan === plan && u.planUntil > now ? u.planUntil : now;
    const to = from + months * MONTH;
    const payment = {
      id: crypto.randomBytes(6).toString('base64url'),
      at: now,
      plan,
      months,
      amount,
      from,
      to,
      ref: String(req.body.ref || '').trim().slice(0, 80) || undefined,
      note: String(req.body.note || '').trim().slice(0, 200) || undefined,
      by: res.locals.user.name,
      byId: res.locals.user.id,
    };
    await db.update('users', u.id, (x) => {
      x.plan = plan;
      x.planUntil = to;
      x.payments = [...(x.payments || []), payment];
    });
    await audit(res.locals.user, 'recorded payment', `user ${u.id}`, `${PLANS[plan].name} × ${months} · ${naira(amount)}${payment.ref ? ` · ref ${payment.ref}` : ''}`);
    res.redirect(`${back}?ok=${encodeURIComponent(`${PLANS[plan].name} recorded: ${naira(amount)}, active until ${new Date(to).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos', dateStyle: 'medium' })}.`)}`);
  });

  r.post('/app-users/:id/plan-end', requireRole('admin'), async (req, res) => {
    const u = db.get('users', req.params.id);
    if (!u || u.mergedInto) return res.status(404).send('Not found');
    const was = planOf(u).plan;
    await db.update('users', u.id, (x) => {
      x.plan = 'free';
      x.planUntil = Date.now();
    });
    await audit(res.locals.user, 'ended plan', `user ${u.id}`, PLANS[was]?.name || was);
    res.redirect(`/admin/app-users/${u.id}?ok=${encodeURIComponent('Plan ended. The user is on Free now.')}`);
  });

  r.post('/app-users/:id/family', requireRole('admin'), async (req, res) => {
    const u = db.get('users', req.params.id);
    if (!u || u.mergedInto) return res.status(404).send('Not found');
    const back = `/admin/app-users/${u.id}`;
    const p = planOf(u);
    if (p.plan !== 'gold' || p.via) return res.redirect(`${back}?err=${encodeURIComponent('Only a paying Gold member can add family.')}`);
    const m = findByPayCode(req.body.code);
    if (!m) return res.redirect(`${back}?err=${encodeURIComponent('No user has that payment code. They can find it in the app under Settings → Plan.')}`);
    if (m.id === u.id) return res.redirect(`${back}?err=${encodeURIComponent("That's this user's own code.")}`);
    if (listAppUsers().filter((x) => x.familyOf === u.id).length >= FAMILY_EXTRA) return res.redirect(`${back}?err=${encodeURIComponent(`Gold covers up to ${FAMILY_EXTRA} family members.`)}`);
    await db.update('users', m.id, (x) => void (x.familyOf = u.id));
    await audit(res.locals.user, 'added family member', `user ${u.id}`, `${m.name || m.id} (${m.payCode})`);
    res.redirect(`${back}?ok=${encodeURIComponent(`${m.name || 'User'} is now covered by this Gold plan.`)}`);
  });

  r.post('/app-users/:id/family/remove', requireRole('admin'), async (req, res) => {
    const m = db.get('users', String(req.body.member || ''));
    if (m && m.familyOf === req.params.id) {
      await db.update('users', m.id, (x) => void delete x.familyOf);
      await audit(res.locals.user, 'removed family member', `user ${req.params.id}`, `${m.name || m.id}`);
    }
    res.redirect(`/admin/app-users/${req.params.id}?ok=${encodeURIComponent('Family member removed.')}`);
  });

  r.post('/prices', requireRole('admin'), async (req, res) => {
    const num = (v) => Math.round(Number(String(v ?? '').replace(/[^\d.]/g, '')));
    const silver = num(req.body.silver);
    const gold = num(req.body.gold);
    const yearlyDiscount = num(req.body.yearlyDiscount);
    const bad = (n, max) => !Number.isFinite(n) || n < 0 || n > max;
    if (bad(silver, 10_000_000) || bad(gold, 10_000_000) || silver < 1 || gold < 1) return res.redirect(`/admin/payments?err=${encodeURIComponent('Enter monthly prices in naira, e.g. 2000.')}`);
    if (bad(yearlyDiscount, 90)) return res.redirect(`/admin/payments?err=${encodeURIComponent('The yearly discount must be between 0 and 90%.')}`);
    const before = prices();
    await setPrices({ silver, gold, yearlyDiscount });
    await audit(res.locals.user, 'changed plan prices', 'prices', `Silver ${naira(before.silver)} → ${naira(silver)}, Gold ${naira(before.gold)} → ${naira(gold)}, yearly discount ${before.yearlyDiscount}% → ${yearlyDiscount}%`);
    res.redirect(`/admin/payments?ok=${encodeURIComponent('Prices saved. The app shows the new prices now.')}`);
  });

  r.post('/pay-account', requireRole('admin'), async (req, res) => {
    const f = (k, n) => String(req.body[k] || '').trim().slice(0, n);
    const a = { bank: f('bank', 60), accountName: f('accountName', 80), accountNumber: f('accountNumber', 20).replace(/\s/g, ''), swift: f('swift', 11).toUpperCase() || undefined };
    const waRaw = f('whatsapp', 20);
    const wa = waRaw.replace(/[\s()-]/g, '');
    if (waRaw && !/^\+?\d{8,15}$/.test(wa)) return res.redirect(`/admin/payments?err=${encodeURIComponent('Enter the WhatsApp number with country code, e.g. +2347040835022.')}`);
    a.whatsapp = wa ? (wa.startsWith('+') ? wa : `+${wa}`) : undefined;
    if (!a.bank || !a.accountName || !/^\d{6,20}$/.test(a.accountNumber)) return res.redirect(`/admin/payments?err=${encodeURIComponent('Enter the bank, account name and a numbers-only account number.')}`);
    await setPayAccount(a);
    await audit(res.locals.user, 'changed payment account', 'payments', `${a.bank} · ${a.accountNumber} · ${a.accountName}${a.whatsapp ? ` · WhatsApp ${a.whatsapp}` : ''}`);
    res.redirect(`/admin/payments?ok=${encodeURIComponent('Payment account saved. The app shows it now.')}`);
  });

  r.get('/payments', requireRole('responder'), (req, res) => {
    const rows = allPayments();
    const sum = (list) => list.reduce((n, p) => n + p.amount, 0);
    const thisMonth = rows.filter((p) => p.at >= monthStart());
    const users = listAppUsers();
    const due = users
      .filter((u) => !u.familyOf && u.plan && u.plan !== 'free' && u.planUntil > Date.now() && u.planUntil - Date.now() < 7 * DAY)
      .sort((a, b) => a.planUntil - b.planUntil);
    page(res, {
      title: 'Payments',
      active: '/admin/payments',
      body: `<h1>Payments</h1>
      <div class="stats" style="margin-bottom:16px">
        <div class="stat"><span class="muted">This month</span><b>${naira(sum(thisMonth))}</b></div>
        <div class="stat"><span class="muted">All time</span><b>${naira(sum(rows))}</b></div>
        <a class="stat" href="/admin/app-users?filter=silver" style="color:inherit;text-decoration:none"><span class="muted">Silver now</span><b>${users.filter((u) => planOf(u).plan === 'silver').length}</b></a>
        <a class="stat" href="/admin/app-users?filter=gold" style="color:inherit;text-decoration:none"><span class="muted">Gold now</span><b>${users.filter((u) => planOf(u).plan === 'gold').length}</b></a>
      </div>
      ${can(res.locals.user, 'admin') ? (() => {
        const pr = prices();
        return `<div class="card"><h2 style="margin-top:0">Plan prices</h2>
        <p class="muted">What users see in the app, on the Plans screen and in other messages. Changes apply straight away to new payments; payments already recorded keep their amount.</p>
        <form method="post" action="/admin/prices" class="inline">
          <label>Silver ₦/month <input name="silver" inputmode="numeric" value="${pr.silver}" required style="width:110px"></label>
          <label>Gold ₦/month <input name="gold" inputmode="numeric" value="${pr.gold}" required style="width:110px"></label>
          <label>Yearly discount % <input name="yearlyDiscount" inputmode="numeric" value="${pr.yearlyDiscount}" required style="width:70px"></label>
          <button>Save prices</button>
        </form>
        <h2>Account people pay into</h2>
        <p class="muted">Shown on the app's Plans screen under "How to subscribe". The WhatsApp number is where people send their receipts (also used on the donate screen).</p>
        ${(() => {
          const a = payAccount();
          return `<form method="post" action="/admin/pay-account" class="inline">
          <input name="bank" value="${esc(a.bank)}" placeholder="Bank" required maxlength="60">
          <input name="accountName" value="${esc(a.accountName)}" placeholder="Account name" required maxlength="80">
          <input name="accountNumber" value="${esc(a.accountNumber)}" placeholder="Account number" required maxlength="20" inputmode="numeric">
          <input name="swift" value="${esc(a.swift || '')}" placeholder="SWIFT (optional)" maxlength="11">
          <input name="whatsapp" value="${esc(receiptWhatsapp())}" placeholder="WhatsApp for receipts, e.g. +234…" maxlength="20" inputmode="tel">
          <button>Save account</button></form>`;
        })()}
        <p class="muted">Paying for a year now: Silver <b>${naira(pr.yearly.silver)}</b> (instead of ${naira(pr.silver * 12)}), Gold <b>${naira(pr.yearly.gold)}</b> (instead of ${naira(pr.gold * 12)}).</p></div>`;
      })() : ''}
      <p class="muted">People pay by bank transfer quoting their payment code (shown in the app under Settings → Plan). Find them under App users (search the code) and record the payment there.</p>
      ${due.length ? `<h2>Ending within 7 days (${due.length})</h2><ul>${due.map((u) => `<li><a href="/admin/app-users/${esc(u.id)}">${esc(u.name || 'Unnamed')}</a> ${planBadge(u, true)}</li>`).join('')}</ul>` : ''}
      <h2>Recorded payments (${rows.length})</h2>
      ${rows.length ? `<table><thead><tr><th>Paid</th><th>User</th><th>Plan</th><th>Amount</th><th>Reference</th><th>Recorded by</th></tr></thead><tbody>${rows
        .slice(0, 500)
        .map((p) => `<tr ${rowLink(`/admin/app-users/${esc(p.user.id)}`)}><td>${esc(time(p.at))}</td><td><b>${esc(p.user.name || 'Unnamed')}</b><br><span class="muted">${esc(p.user.payCode || '')}</span></td>
          <td>${esc(PLANS[p.plan]?.name || p.plan)} × ${p.months}</td><td>${naira(p.amount)}</td><td>${esc(p.ref || '')}</td><td>${esc(p.by || '')}</td></tr>`)
        .join('')}</tbody></table>` : '<p class="muted">No payments recorded yet.</p>'}`,
    });
  });

  // --- donations ---
  r.get('/donations', requireRole('responder'), (req, res) => {
    const rows = db.all('donations').sort((a, b) => b.at - a.at);
    const sum = (list) => list.reduce((n, d) => n + d.amount, 0);
    const d = donateInfo();
    const canRecord = can(res.locals.user, 'admin');
    page(res, {
      title: 'Donations',
      active: '/admin/donations',
      body: `<h1>Donations</h1>
      <div class="stats" style="margin-bottom:16px">
        <div class="stat"><span class="muted">This month</span><b>${naira(sum(rows.filter((x) => x.at >= monthStart())))}</b></div>
        <div class="stat"><span class="muted">All time</span><b>${naira(sum(rows))}</b></div>
        <div class="stat"><span class="muted">Donations</span><b>${rows.length}</b></div>
      </div>
      <p class="muted">Shown to users in the app (Settings → Support SafeNg) and in the morning email: <b>${esc(d.bank)}</b> · ${esc(d.accountNumber)} · ${esc(d.accountName)} · SWIFT ${esc(d.swift)}.</p>
      ${canRecord ? `<h2>Record a donation</h2>
      <form method="post" action="/admin/donations" class="inline">
        <input name="name" placeholder="Donor name (or Anonymous)" maxlength="80">
        <input name="amount" inputmode="numeric" placeholder="Amount ₦" required>
        <input name="ref" placeholder="Bank reference" maxlength="80">
        <input name="note" placeholder="Note (optional)" maxlength="200">
        <button>Record donation</button>
      </form>` : ''}
      <h2>Received (${rows.length})</h2>
      ${rows.length ? `<table><thead><tr><th>Recorded</th><th>Donor</th><th>Amount</th><th>Reference</th><th>Note</th><th>By</th></tr></thead><tbody>${rows
        .slice(0, 500)
        .map((x) => `<tr><td>${esc(time(x.at))}</td><td><b>${esc(x.name || 'Anonymous')}</b></td><td>${naira(x.amount)}</td><td>${esc(x.ref || '')}</td><td>${esc(x.note || '')}</td><td>${esc(x.by || '')}</td></tr>`)
        .join('')}</tbody></table>` : '<p class="muted">No donations recorded yet.</p>'}`,
    });
  });

  r.post('/donations', requireRole('admin'), async (req, res) => {
    const amount = Math.round(Number(String(req.body.amount || '').replace(/[^\d.]/g, '')));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) return res.redirect(`/admin/donations?err=${encodeURIComponent('Enter the amount in naira, e.g. 5000.')}`);
    const id = crypto.randomBytes(6).toString('base64url');
    const name = String(req.body.name || '').trim().slice(0, 80) || undefined;
    await db.put('donations', id, {
      id,
      at: Date.now(),
      amount,
      name,
      ref: String(req.body.ref || '').trim().slice(0, 80) || undefined,
      note: String(req.body.note || '').trim().slice(0, 200) || undefined,
      by: res.locals.user.name,
      byId: res.locals.user.id,
    });
    await audit(res.locals.user, 'recorded donation', `donation ${id}`, `${name || 'Anonymous'} ${naira(amount)}`);
    res.redirect(`/admin/donations?ok=${encodeURIComponent(`Donation recorded: ${naira(amount)}. Thank you, ${name || 'Anonymous'}!`)}`);
  });

  // --- game ideas (users suggest games and quizzes from Brain break) ---
  r.get('/game-ideas', (req, res) => {
    const rows = db.all('gameIdeas').sort((a, b) => b.at - a.at);
    const fresh = rows.filter((x) => !x.reviewedAt).length;
    const canMark = can(res.locals.user, 'responder');
    page(res, {
      title: 'Game ideas',
      active: '/admin/game-ideas',
      body: `<h1>Game ideas</h1>
      <p class="muted">Games and quizzes people would like in Brain break (Home → Brain break → Suggest a game). ${fresh} new.</p>
      ${rows.length ? `<table><thead><tr><th>Sent</th><th>Idea</th><th>From</th><th>Status</th></tr></thead><tbody>${rows
        .slice(0, 500)
        .map((x) => `<tr><td>${esc(time(x.at))}</td><td>${esc(x.text)}</td><td>${esc(x.name || 'Anonymous')}${x.userId ? ` · <a href="/admin/app-users/${esc(x.userId)}">user</a>` : ''}${x.lang ? ` <span class="muted">(${esc(x.lang)})</span>` : ''}</td><td>${
          x.reviewedAt
            ? `<span class="muted">Reviewed by ${esc(x.reviewedBy || '')}</span>`
            : canMark
              ? `<form method="post" action="/admin/game-ideas/${esc(x.id)}/reviewed" class="inline"><button>Mark reviewed</button></form>`
              : '<b>New</b>'
        }</td></tr>`)
        .join('')}</tbody></table>` : '<p class="muted">No ideas yet.</p>'}`,
    });
  });

  r.post('/game-ideas/:id/reviewed', requireRole('responder'), async (req, res) => {
    const by = res.locals.user.name;
    const x = await db.update('gameIdeas', req.params.id, (i) => {
      if (!i.reviewedAt) Object.assign(i, { reviewedAt: Date.now(), reviewedBy: by });
    });
    if (x) await audit(res.locals.user, 'reviewed game idea', `game idea ${req.params.id}`, x.text.slice(0, 120));
    res.redirect('/admin/game-ideas');
  });

  // --- morning newsletter ---
  r.get('/newsletter', requireRole('admin'), async (req, res) => {
    const s = newsletterSettings();
    const preview = await morningEmail({ id: 'preview', name: res.locals.user.name });
    const history = s.history || [];
    page(res, {
      title: 'Newsletter',
      active: '/admin/newsletter',
      body: `<h1>Morning newsletter</h1>
      <div class="stats" style="margin-bottom:16px">
        <div class="stat"><span class="muted">Status</span><b>${s.paused ? 'Paused' : 'On'}</b></div>
        <div class="stat"><span class="muted">Sends at</span><b>${s.hour}:00 local</b></div>
        <div class="stat"><span class="muted">People per day</span><b>${s.count}</b></div>
        <div class="stat"><span class="muted">Can receive</span><b>${eligibleUsers().length}</b></div>
      </div>
      <p class="muted">Every day ${s.count} signed-in users worldwide (people emailed least recently first) get a prayer, a reminder to stay alert and report crime, a safety tip, a tip from each continent and how to donate, at ${s.hour}:00 in their own time zone. Users can unsubscribe in the email or in Settings. ${s.batchDay ? `Today (${esc(s.batchDay)} UTC): ${(s.batch || []).length} picked, ${(s.batchSent || []).length} done so far.` : 'Not started yet.'}</p>
      <div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">
        <form method="post" action="/admin/newsletter/${s.paused ? 'resume' : 'pause'}"><button${s.paused ? '' : ' class="plain"'}>${s.paused ? 'Resume' : 'Pause'}</button></form>
        <form method="post" action="/admin/newsletter/test"><button class="plain">Send me a test</button></form>
        <form method="post" action="/admin/newsletter/send" onsubmit="return confirm('Send today\'s newsletter to ${s.count} people now?')"><button>Send today's now</button></form>
      </div>
      <h2>Today's email</h2>
      <div class="card"><p><b>${esc(preview.subject)}</b></p><p><i>${esc(preview.prayer)}</i></p><p class="muted">Tip: ${esc(preview.tip)}</p><p class="muted">${preview.world.map((w) => `<b>${esc(w.continent)}:</b> ${esc(w.tip)}`).join('<br>')}</p></div>
      <h2>Sent (${history.length})</h2>
      ${history.length ? `<table><thead><tr><th>Day (UTC)</th><th>Sent</th><th>Failed</th><th>Could receive</th><th>By</th></tr></thead><tbody>${history
        .map((h) => `<tr><td>${esc(h.day)}</td><td>${h.sent}</td><td>${h.failed}</td><td>${h.eligible}</td><td>${esc(h.by || `Schedule${h.picked != null ? ` (${h.picked} picked)` : ''}`)}</td></tr>`)
        .join('')}</tbody></table>` : '<p class="muted">Nothing sent yet.</p>'}`,
    });
  });
  r.post('/newsletter/:action', requireRole('admin'), async (req, res) => {
    const a = req.params.action;
    if (a === 'pause' || a === 'resume') {
      await saveSettings({ paused: a === 'pause' });
      await audit(res.locals.user, `${a}d morning newsletter`, 'newsletter', '');
      return res.redirect(`/admin/newsletter?ok=${encodeURIComponent(a === 'pause' ? 'Paused.' : 'Resumed.')}`);
    }
    if (a === 'test') {
      try {
        await sendEmail({ to: res.locals.user.email, ...(await morningEmail({ id: 'preview', name: res.locals.user.name })) });
        return res.redirect(`/admin/newsletter?ok=${encodeURIComponent(`Test sent to ${res.locals.user.email}.`)}`);
      } catch (e) {
        return res.redirect(`/admin/newsletter?err=${encodeURIComponent(`Couldn't send: ${e.message}`)}`);
      }
    }
    if (a === 'send') {
      const run = await runNewsletter({ by: res.locals.user.name });
      await audit(res.locals.user, 'sent morning newsletter now', 'newsletter', `${run.sent} sent`);
      return res.redirect(`/admin/newsletter?ok=${encodeURIComponent(`Sent to ${run.sent} people${run.failed ? `, ${run.failed} failed` : ''}.`)}`);
    }
    res.status(404).send('Not found');
  });

  // --- rides ---
  r.get('/rides', (_req, res) => {
    const rows = db.all('rides').slice(0, 300);
    page(res, {
      title: 'Rides',
      active: '/admin/rides',
      body: `<h1>Rides</h1><p class="muted">Vehicle checks users made before entering a car.</p>
      ${rows.length ? `<table><thead><tr><th>When</th><th>Person</th><th>Plate</th><th>Pickup</th><th>Photos</th></tr></thead><tbody>${rows
        .map(
          (x) => `<tr ${rowLink(`/admin/rides/${esc(x.id)}`)}><td>${esc(time(x.createdAt))}</td><td>${esc(x.name)}</td><td><b>${esc(x.plate || '—')}</b></td>
          <td>${place(x.startLocation)}</td><td>${x.photos[0] ? `<img class="thumb" src="/media/${esc(x.photos[0].file)}" alt="">` : ''} ${x.photos.length}</td></tr>`,
        )
        .join('')}</tbody></table>` : '<p class="muted">No rides yet.</p>'}`,
    });
  });

  r.get('/rides/:id', (req, res) => {
    const x = db.get('rides', req.params.id);
    if (!x) return res.status(404).send('Not found');
    const linked = db.all('incidents').filter((i) => i.rideId === x.id);
    page(res, {
      title: `Ride: ${x.name}`,
      active: '/admin/rides',
      body: `<p><a href="/admin/rides">← All rides</a></p><h1>Ride: ${esc(x.name)}</h1>
      <p>${x.plate ? `Plate <b>${esc(x.plate)}</b> · ` : ''}${esc(time(x.createdAt))} · pickup ${place(x.startLocation)}</p>
      ${x.notes ? `<p style="white-space:pre-wrap">${esc(x.notes)}</p>` : ''}
      ${linked.length ? `<p>⚠️ Linked SOS: ${linked.map((i) => `<a href="/admin/incidents/${esc(i.id)}">${esc(time(i.createdAt))}</a>`).join(', ')}</p>` : ''}
      ${photosHtml(x.photos)}`,
    });
  });

  // --- hotspot map ---
  r.get('/map', (req, res) => {
    const days = [7, 30, 90, 365].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    const since = Date.now() - days * DAY;
    const points = [
      ...db
        .all('reports')
        .filter((x) => x.location && x.createdAt >= since)
        .map((x) => ({ t: 'report', lat: x.location.lat, lng: x.location.lng, title: x.category || 'Report', when: time(x.createdAt), href: `/admin/reports/${x.id}` })),
      ...db
        .all('incidents')
        .filter((i) => i.locations[0] && i.createdAt >= since)
        .map((i) => ({ t: 'sos', lat: i.locations[0].lat, lng: i.locations[0].lng, title: `SOS: ${i.name}${i.type ? ` · ${EMERGENCY_TYPES[i.type]}` : ''}`, when: time(i.createdAt), href: `/admin/incidents/${i.id}`, active: !i.resolved })),
    ].slice(0, 2000);
    const nonce = crypto.randomBytes(16).toString('base64');
    // OSM's tile usage policy requires a Referer, so relax the admin-wide no-referrer here.
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.set(
      'Content-Security-Policy',
      `default-src 'self'; script-src 'nonce-${nonce}' https://unpkg.com; style-src 'self' 'unsafe-inline' https://unpkg.com; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; frame-ancestors 'none'`,
    );
    // JSON inside <script>: escape "<" so no value can close the tag.
    const data = JSON.stringify(points).replace(/</g, '\\u003c');
    page(res, {
      title: 'Hotspot map',
      active: '/admin/map',
      head: `<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">`,
      body: `<h1>Hotspot map</h1>
      <div class="filters">${[7, 30, 90, 365].map((d) => `<a href="?days=${d}" class="${d === days ? 'on' : ''}">Last ${d} days</a>`).join('')}
        <span class="muted"><span style="color:#e5322d">●</span> SOS &nbsp; <span style="color:#2e90fa">●</span> Crime report · ${points.length} points</span></div>
      <div id="map" style="height:70vh;border-radius:12px;border:1px solid var(--border)"></div>
      <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="" nonce="${nonce}"></script>
      <script nonce="${nonce}">
        const points = ${data};
        const map = L.map('map').setView([9.08, 8.68], 6); // Nigeria
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
        const markers = points.map((p) => {
          const m = L.circleMarker([p.lat, p.lng], {
            radius: p.t === 'sos' ? 9 : 7, weight: 2,
            color: p.t === 'sos' ? '#e5322d' : '#2e90fa', fillOpacity: p.active ? 0.9 : 0.45,
          }).addTo(map);
          // Build popups from text nodes, never HTML, so user-written text cannot inject markup.
          const el = document.createElement('div');
          const a = document.createElement('a'); a.href = p.href; a.textContent = p.title;
          const s = document.createElement('div'); s.textContent = p.when; s.style.color = '#667085';
          el.append(a, s); m.bindPopup(el);
          return m;
        });
        if (markers.length) map.fitBounds(L.featureGroup(markers).getBounds().pad(0.2), { maxZoom: 14 });
      </script>`,
    });
  });

  // --- my account ---
  r.get('/account', (_req, res) => {
    const u = res.locals.user;
    page(res, {
      title: 'My account',
      active: '',
      body: `<h1>My account</h1>
      ${u.mustChangePassword ? '<div class="card" style="border-color:var(--amber)">Please choose your own password before continuing.</div>' : ''}
      <div class="two"><div class="card">
        <p><b>${esc(u.name)}</b><br>${esc(u.email)}<br>Role: ${ROLE_LABELS[u.role]} <span class="muted">· ${esc(ROLE_HELP[u.role])}</span></p>
      </div><div class="card"><h2 style="margin-top:0">Change password</h2>
        <form method="post" action="/admin/account/password">
          <p><input type="password" name="current" placeholder="Current password" autocomplete="current-password" required style="width:100%"></p>
          <p><input type="password" name="next" placeholder="New password (${MIN_PASSWORD}+ characters)" autocomplete="new-password" minlength="${MIN_PASSWORD}" required style="width:100%"></p>
          <p><input type="password" name="confirm" placeholder="Repeat new password" autocomplete="new-password" required style="width:100%"></p>
          <button>Change password</button>
        </form></div></div>`,
    });
  });

  r.post('/account/password', async (req, res) => {
    const u = res.locals.user;
    const { current = '', next = '', confirm = '' } = req.body;
    const fail = (msg) => res.redirect(`/admin/account?err=${encodeURIComponent(msg)}`);
    if (!(await verifyPassword(current, u.passwordHash))) return fail('Your current password is wrong.');
    if (next !== confirm) return fail('The new passwords do not match.');
    const problem = passwordProblem(next);
    if (problem) return fail(problem);
    if (next === current) return fail('Choose a password different from the current one.');
    const passwordHash = await hashPassword(next);
    const updated = await db.update('admins', u.id, (a) => {
      a.passwordHash = passwordHash;
      a.mustChangePassword = false;
      a.sessionVersion += 1; // log out other devices
    });
    await startSession(req, res, updated, { remember: sessionRemembered(req) });
    await audit(u, 'changed own password');
    res.redirect('/admin?ok=' + encodeURIComponent('Password changed.'));
  });

  // --- admin accounts (Admin role only) ---
  const roleOptions = (selected, me) =>
    Object.keys(ROLES)
      .filter((k) => k !== 'super' || can(me, 'super') || selected === 'super')
      .map((k) => `<option value="${k}" ${k === selected ? 'selected' : ''}>${ROLE_LABELS[k]}</option>`)
      .join('');

  r.get('/users', requireRole('admin'), (_req, res) => {
    const me = res.locals.user;
    const users = listAdmins().sort((a, b) => ROLES[b.role] - ROLES[a.role] || a.name.localeCompare(b.name));
    page(res, {
      title: 'Admins',
      active: '/admin/users',
      body: `<h1>Admin accounts</h1>
      <table><thead><tr><th>Name</th><th>Role</th><th>Last login</th><th>Status</th><th></th></tr></thead><tbody>
      ${users
        .map(
          (u) => `<tr><td><b>${esc(u.name)}</b>${u.id === me.id ? ' <span class="muted">(you)</span>' : ''}<br><span class="muted">${esc(u.email)}</span></td>
          <td>${ROLE_LABELS[u.role]}</td>
          <td>${u.lastLoginAt ? `${esc(time(u.lastLoginAt))}` : '<span class="muted">Never</span>'}</td>
          <td>${u.disabled ? '<span class="badge">Disabled</span>' : u.mustChangePassword ? '<span class="badge b-amber">Must set password</span>' : '<span class="badge b-green">Active</span>'}</td>
          <td><a href="/admin/users/${esc(u.id)}">Manage</a></td></tr>`,
        )
        .join('')}</tbody></table>
      <h2>Add an admin</h2>
      <div class="card"><form class="inline" method="post" action="/admin/users">
        <input name="name" placeholder="Full name" maxlength="60" required>
        <input type="email" name="email" placeholder="Email" required>
        <select name="role">${roleOptions('viewer', me)}</select>
        <button>Create account</button></form>
        <ul class="muted">${Object.keys(ROLES).map((k) => `<li><b>${ROLE_LABELS[k]}:</b> ${esc(ROLE_HELP[k])}</li>`).join('')}</ul>
        <p class="muted">A temporary password is shown once after creating. Share it privately; they must change it when they first log in.</p>
      </div>`,
    });
  });

  // Shows a freshly generated password exactly once (never stored in plain text).
  const showTempPassword = (res, user, password, heading) =>
    page(res, {
      title: heading,
      active: '/admin/users',
      body: `<h1>${esc(heading)}</h1><div class="card">
        <p>Send these details to <b>${esc(user.name)}</b> privately (not in a group chat):</p>
        <p>Login: <code>/admin</code><br>Email: <b>${esc(user.email)}</b><br>Temporary password: <b style="font-size:20px;letter-spacing:1px">${esc(password)}</b></p>
        <p class="muted">This password is shown only now. They will be asked to change it when they log in.</p>
        <p><a href="/admin/users">Back to admin accounts</a></p></div>`,
    });

  r.post('/users', requireRole('admin'), async (req, res) => {
    const email = normEmail(req.body.email);
    const name = String(req.body.name || '').trim();
    const role = ROLES[req.body.role] && (req.body.role !== 'super' || can(res.locals.user, 'super')) ? req.body.role : 'viewer';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) return res.redirect('/admin/users?err=' + encodeURIComponent('Enter a name and a valid email.'));
    if (findAdminByEmail(email)) return res.redirect('/admin/users?err=' + encodeURIComponent('An account with that email already exists.'));
    const password = generatePassword();
    const user = await createAdmin({ email, name, role, password, mustChangePassword: true });
    await audit(res.locals.user, 'created admin', user.email, ROLE_LABELS[role]);
    showTempPassword(res, user, password, 'Account created');
  });

  r.get('/users/:id', requireRole('admin'), (req, res) => {
    const u = db.get('admins', req.params.id);
    if (!u) return res.status(404).send('Not found');
    const isMe = u.id === res.locals.user.id;
    const recent = db
      .all('audit')
      .filter((a) => a.actorId === u.id)
      .slice(0, 15);
    page(res, {
      title: u.name,
      active: '/admin/users',
      body: `<p><a href="/admin/users">← Admin accounts</a></p><h1>${esc(u.name)}</h1>
      <p class="muted">${esc(u.email)} · created ${esc(time(u.createdAt))} · last login ${u.lastLoginAt ? esc(time(u.lastLoginAt)) : 'never'}</p>
      ${isMe ? '<div class="card">This is your account. Another admin must change your role or disable you, so the team can never lock itself out.</div>' : `
      <div class="two">
        <div class="card"><h2 style="margin-top:0">Role</h2>
          <form class="inline" method="post" action="/admin/users/${esc(u.id)}/role"><select name="role">${roleOptions(u.role, res.locals.user)}</select><button>Save role</button></form>
          <p class="muted">${esc(ROLE_HELP[u.role])}</p></div>
        <div class="card"><h2 style="margin-top:0">Access</h2>
          <form class="inline" method="post" action="/admin/users/${esc(u.id)}/reset" onsubmit="return confirm('Reset this password? They will be logged out.')"><button class="plain">Reset password</button></form>
          <p></p>
          <form class="inline" method="post" action="/admin/users/${esc(u.id)}/${u.disabled ? 'enable' : 'disable'}">
            <button class="${u.disabled ? '' : 'danger'}">${u.disabled ? 'Re-enable account' : 'Disable account'}</button></form>
          <p class="muted">Disabling logs them out immediately. Their notes and history stay.</p>
          ${can(res.locals.user, 'super') ? `<form class="inline" method="post" action="/admin/users/${esc(u.id)}/delete" onsubmit="return confirm('Delete this admin account for good? This cannot be undone.')"><button class="danger">Delete account</button></form>
          <p class="muted">Only Super admins can delete. Their past notes and the activity log keep their name.</p>` : ''}</div>
      </div>`}
      <h2>Recent activity</h2>
      ${recent.length ? auditTable(recent) : '<p class="muted">No activity yet.</p>'}`,
    });
  });

  // Never allow the last active Super admin to be demoted, disabled or deleted.
  const wouldOrphan = (u, nextRole, nextDisabled) =>
    u.role === 'super' && !u.disabled && (nextRole !== 'super' || nextDisabled) && activeAdminCount() <= 1;
  const ORPHAN = 'There must always be at least one active Super admin.';

  async function changeUser(req, res, fn, action, detail) {
    const u = db.get('admins', req.params.id);
    if (!u) return void res.status(404).send('Not found');
    const back = `/admin/users/${encodeURIComponent(u.id)}`;
    if (u.id === res.locals.user.id) return void res.redirect(`${back}?err=${encodeURIComponent('You cannot change your own access.')}`);
    if (u.role === 'super' && !can(res.locals.user, 'super'))
      return void res.redirect(`${back}?err=${encodeURIComponent('Only a Super admin can change a Super admin.')}`);
    const error = await fn(u);
    if (error) return void res.redirect(`${back}?err=${encodeURIComponent(error)}`);
    await audit(res.locals.user, action, u.email, detail?.(u) || '');
    return back;
  }

  r.post('/users/:id/role', requireRole('admin'), async (req, res) => {
    const role = req.body.role;
    const back = await changeUser(
      req,
      res,
      async (u) => {
        if (!ROLES[role]) return 'Unknown role.';
        if (role === 'super' && !can(res.locals.user, 'super')) return 'Only a Super admin can make someone a Super admin.';
        if (wouldOrphan(u, role, u.disabled)) return ORPHAN;
        await db.update('admins', u.id, (a) => {
          a.role = role;
          a.sessionVersion += 1;
        });
      },
      'changed admin role',
      () => ROLE_LABELS[role],
    );
    if (back) res.redirect(`${back}?ok=${encodeURIComponent('Role updated. They have been logged out to apply it.')}`);
  });

  for (const [path, disabled] of [['disable', true], ['enable', false]]) {
    r.post(`/users/:id/${path}`, requireRole('admin'), async (req, res) => {
      const back = await changeUser(
        req,
        res,
        async (u) => {
          if (wouldOrphan(u, u.role, disabled)) return ORPHAN;
          await db.update('admins', u.id, (a) => {
            a.disabled = disabled;
            a.sessionVersion += 1;
          });
        },
        disabled ? 'disabled admin' : 're-enabled admin',
      );
      if (back) res.redirect(`${back}?ok=${encodeURIComponent(disabled ? 'Account disabled.' : 'Account re-enabled.')}`);
    });
  }

  r.post('/users/:id/reset', requireRole('admin'), async (req, res) => {
    const password = generatePassword();
    const passwordHash = await hashPassword(password);
    const back = await changeUser(
      req,
      res,
      async (u) => {
        await db.update('admins', u.id, (a) => {
          a.passwordHash = passwordHash;
          a.mustChangePassword = true;
          a.sessionVersion += 1;
        });
      },
      'reset admin password',
    );
    if (back) showTempPassword(res, db.get('admins', req.params.id), password, 'Password reset');
  });

  r.post('/users/:id/delete', requireRole('super'), async (req, res) => {
    const u = db.get('admins', req.params.id);
    if (!u) return res.status(404).send('Not found');
    const back = `/admin/users/${encodeURIComponent(u.id)}`;
    if (u.id === res.locals.user.id) return res.redirect(`${back}?err=${encodeURIComponent('You cannot delete your own account.')}`);
    if (wouldOrphan(u, 'viewer', true)) return res.redirect(`${back}?err=${encodeURIComponent(ORPHAN)}`);
    await db.removeMany('admins', [u.id]);
    await audit(res.locals.user, 'deleted admin', u.email, `${u.name} (${ROLE_LABELS[u.role] || u.role})`);
    res.redirect('/admin/users?ok=' + encodeURIComponent(`${u.name}'s admin account was deleted.`));
  });

  // --- activity log (Admin role only) ---
  function auditTable(rows) {
    return `<table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Target</th><th>Detail</th></tr></thead><tbody>${rows
      .map(
        (a) => `<tr><td style="white-space:nowrap">${esc(time(a.createdAt))}</td><td>${esc(a.actor)}</td><td><b>${esc(a.action)}</b></td>
        <td>${esc(a.target)}</td><td class="muted">${esc(a.detail)}</td></tr>`,
      )
      .join('')}</tbody></table>`;
  }

  r.get('/audit', requireRole('admin'), (req, res) => {
    const who = String(req.query.who || '');
    let rows = db.all('audit');
    if (who) rows = rows.filter((a) => a.actorId === who);
    const people = listAdmins();
    page(res, {
      title: 'Activity log',
      active: '/admin/audit',
      body: `<h1>Activity log</h1>
      <form class="filters" method="get"><select name="who" onchange="this.form.submit()"><option value="">Everyone</option>
        ${people.map((u) => `<option value="${esc(u.id)}" ${u.id === who ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>
        <span class="muted">Latest ${Math.min(rows.length, 500)} of ${rows.length} entries</span></form>
      ${rows.length ? auditTable(rows.slice(0, 500)) : '<p class="muted">Nothing yet.</p>'}`,
    });
  });

  return r;
}
