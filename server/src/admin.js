// SafeNg admin dashboard: server-rendered, password-protected (ADMIN_PASSWORD).
// Mounted at /admin. Sees live SOS incidents, crime reports, rides and a hotspot map.
import express from 'express';
import crypto from 'node:crypto';
import * as db from './db.js';

const PASSWORD = process.env.ADMIN_PASSWORD || '';
// Deriving the secret from the password means changing the password logs everyone out.
const SECRET = process.env.ADMIN_SESSION_SECRET || crypto.createHash('sha256').update('safeng-admin:' + PASSWORD).digest('hex');
const COOKIE = 'safeng_admin';
const SESSION_MS = 12 * 60 * 60_000;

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
const place = (l) => (l ? esc(l.address || `${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}`) : '<span class="muted">Unknown</span>');
const DAY = 24 * 60 * 60_000;
const reportStatus = (r) => r.status || 'new';
const lastLoc = (i) => i.locations?.[i.locations.length - 1];

function sign(value) {
  return crypto.createHmac('sha256', SECRET).update(value).digest('base64url');
}
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
function cookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || '')
      .split(';')
      .map((c) => c.trim().split('='))
      .filter(([k, v]) => k && v)
      .map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]),
  );
}
function isLoggedIn(req) {
  const [exp, sig] = (cookies(req)[COOKIE] || '').split('.');
  return !!exp && !!sig && Number(exp) > Date.now() && safeEqual(sig, sign(exp));
}
function setSession(req, res, maxAgeMs) {
  const exp = String(Date.now() + maxAgeMs);
  const value = maxAgeMs > 0 ? `${exp}.${sign(exp)}` : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${value}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${Math.max(0, Math.floor(maxAgeMs / 1000))}${req.secure ? '; Secure' : ''}`,
  );
}

// Failed-login throttle: 5 wrong passwords per IP per 15 minutes.
const failures = new Map();
function tooManyFailures(ip) {
  const recent = (failures.get(ip) || []).filter((t) => Date.now() - t < 15 * 60_000);
  failures.set(ip, recent);
  return recent.length >= 5;
}

// ---------- layout ----------
const NAV = [
  ['/admin', 'Overview'],
  ['/admin/incidents', 'SOS incidents'],
  ['/admin/reports', 'Crime reports'],
  ['/admin/rides', 'Rides'],
  ['/admin/map', 'Hotspot map'],
];

function page(res, { title, active, body, refresh, head = '' }) {
  res.type('html').send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
${refresh ? `<meta http-equiv="refresh" content="${refresh}">` : ''}
<title>${esc(title)} · SafeNg Admin</title>
${head}
<style>
  :root{--bg:#0b0f14;--surface:#141a22;--alt:#1c2430;--border:#2a3442;--text:#f2f4f7;--muted:#98a2b3;--red:#e5322d;--green:#12b76a;--amber:#f79009;--blue:#2e90fa}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  a{color:var(--blue)}
  header{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:12px 20px;border-bottom:1px solid var(--border);background:var(--surface);position:sticky;top:0;z-index:1000}
  header strong{font-size:17px;margin-right:8px}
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
  .filters a.on{background:var(--red);border-color:var(--red)}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
  .grid img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:8px;display:block}
  .grid figure{margin:0} figcaption{font-size:12px;color:var(--muted);margin-top:4px}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:14px} @media(max-width:800px){.two{grid-template-columns:1fr}}
  input,select,textarea,button{font:inherit;color:var(--text);background:var(--alt);border:1px solid var(--border);border-radius:8px;padding:8px 10px}
  textarea{width:100%;min-height:70px} button{cursor:pointer;background:var(--blue);border-color:var(--blue);font-weight:600}
  button.danger{background:var(--red);border-color:var(--red)} button.plain{background:transparent;border-color:var(--border)}
  form.inline{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  audio{width:100%;max-width:420px} ul.notes{padding-left:18px} .notes li{margin-bottom:6px}
  .thumb{width:44px;height:44px;object-fit:cover;border-radius:6px}
</style></head><body>
<header><strong>🛡️ SafeNg Admin</strong>
<nav>${NAV.map(([href, label]) => `<a href="${href}" class="${active === href ? 'on' : ''}">${label}</a>`).join('')}</nav>
<form method="post" action="/admin/logout"><button class="plain">Log out</button></form></header>
<main>${body}</main></body></html>`);
}

const incidentBadge = (i) =>
  i.resolved
    ? `<span class="badge b-green">${i.closedBy === 'admin' ? 'Closed by admin' : 'Safe'}</span>`
    : `<span class="badge b-red">ACTIVE</span>`;
const statusBadge = (s) =>
  `<span class="badge ${{ new: 'b-red', reviewing: 'b-amber', forwarded: 'b-blue', closed: 'b-green' }[s] || ''}">${esc(REPORT_STATUSES[s] || s)}</span>`;

function notesHtml(notes = [], action) {
  return `<h2>Admin notes</h2>
  ${notes.length ? `<ul class="notes">${notes.map((n) => `<li>${esc(n.text)} <span class="muted">· ${esc(time(n.at))}</span></li>`).join('')}</ul>` : '<p class="muted">No notes yet.</p>'}
  <form method="post" action="${action}"><textarea name="note" maxlength="1000" placeholder="e.g. Called contact, police informed at Ikeja division…" required></textarea><p><button>Add note</button></p></form>`;
}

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
  r.use(express.urlencoded({ extended: false, limit: '20kb' }));

  r.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    });
    if (!PASSWORD) {
      return res.status(503).type('text').send('Admin is disabled. Set the ADMIN_PASSWORD environment variable (at least 10 characters) and restart.');
    }
    if (PASSWORD.length < 10) {
      return res.status(503).type('text').send('ADMIN_PASSWORD is too short. Use at least 10 characters and restart.');
    }
    // Reject cross-site form posts (defence in depth on top of SameSite=Strict).
    if (req.method === 'POST' && req.headers.origin) {
      const origin = req.headers.origin.replace(/^https?:\/\//, '');
      if (origin !== req.get('host')) return res.status(403).send('Bad origin');
    }
    next();
  });

  // --- auth ---
  const loginPage = (res, error) =>
    res.type('html').send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>SafeNg Admin login</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0f14;color:#f2f4f7;font:16px system-ui,sans-serif}
form{background:#141a22;border:1px solid #2a3442;border-radius:14px;padding:28px;width:min(360px,90vw)}h1{font-size:20px;margin:0 0 16px}
input,button{width:100%;font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #2a3442;background:#1c2430;color:#f2f4f7;margin-bottom:12px}
button{background:#e5322d;border-color:#e5322d;font-weight:700;cursor:pointer}.err{color:#fda29b;margin:0 0 12px}</style></head>
<body><form method="post" action="/admin/login"><h1>🛡️ SafeNg Admin</h1>${error ? `<p class="err">${esc(error)}</p>` : ''}
<input type="password" name="password" placeholder="Admin password" autocomplete="current-password" autofocus required>
<button>Log in</button></form></body></html>`);

  r.get('/login', (req, res) => (isLoggedIn(req) ? res.redirect('/admin') : loginPage(res)));

  r.post('/login', (req, res) => {
    if (tooManyFailures(req.ip)) return loginPage(res.status(429), 'Too many attempts. Try again in 15 minutes.');
    if (!safeEqual(req.body?.password || '', PASSWORD)) {
      failures.get(req.ip).push(Date.now());
      return loginPage(res.status(401), 'Wrong password.');
    }
    failures.delete(req.ip);
    setSession(req, res, SESSION_MS);
    res.redirect('/admin');
  });

  r.post('/logout', (req, res) => {
    setSession(req, res, 0);
    res.redirect('/admin/login');
  });

  r.use((req, res, next) => (isLoggedIn(req) ? next() : res.redirect('/admin/login')));

  // --- overview ---
  r.get('/', (_req, res) => {
    const incidents = db.all('incidents');
    const reports = db.all('reports');
    const rides = db.all('rides');
    const active = incidents.filter((i) => !i.resolved);
    const since = (rows, ms) => rows.filter((x) => Date.now() - x.createdAt < ms).length;
    const fresh = reports.filter((x) => reportStatus(x) === 'new');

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
      <h2>🚨 Active SOS (${active.length})</h2>
      ${active.length ? incidentTable(active) : '<p class="muted">No active SOS right now. This page refreshes every 20 seconds.</p>'}
      <h2>Latest crime reports</h2>
      ${reports.length ? reportTable(reports.slice(0, 8)) : '<p class="muted">No reports yet.</p>'}`,
    });
  });

  // --- incidents ---
  function incidentTable(rows) {
    return `<table><thead><tr><th>Started</th><th>Person</th><th>Last location</th><th>Clips</th><th>Status</th></tr></thead><tbody>
    ${rows
      .map((i) => {
        const l = lastLoc(i);
        return `<tr ${rowLink(`/admin/incidents/${esc(i.id)}`)}><td>${esc(time(i.createdAt))}<br><span class="muted">${ago(i.createdAt)}</span></td>
        <td>${esc(i.name)}</td><td>${place(l)}${l ? `<br><span class="muted">updated ${ago(l.at)}</span>` : ''}</td>
        <td>${i.audio.length}</td><td>${incidentBadge(i)}</td></tr>`;
      })
      .join('')}</tbody></table>`;
  }

  r.get('/incidents', (req, res) => {
    const status = ['active', 'resolved'].includes(req.query.status) ? req.query.status : 'all';
    let rows = db.all('incidents');
    if (status === 'active') rows = rows.filter((i) => !i.resolved);
    if (status === 'resolved') rows = rows.filter((i) => i.resolved);
    const f = (s, label) => `<a href="?status=${s}" class="${status === s ? 'on' : ''}">${label}</a>`;
    page(res, {
      title: 'SOS incidents',
      active: '/admin/incidents',
      refresh: status === 'active' ? 20 : undefined,
      body: `<h1>SOS incidents</h1><div class="filters">${f('all', 'All')}${f('active', 'Active')}${f('resolved', 'Resolved')}<span class="muted">${rows.length} shown${rows.length > 300 ? ' (latest 300)' : ''}</span></div>
      ${rows.length ? incidentTable(rows.slice(0, 300)) : '<p class="muted">None.</p>'}`,
    });
  });

  r.get('/incidents/:id', (req, res) => {
    const i = db.get('incidents', req.params.id);
    if (!i) return res.status(404).send('Not found');
    const l = lastLoc(i);
    const ride = i.rideId && db.get('rides', i.rideId);
    page(res, {
      title: `SOS: ${i.name}`,
      active: '/admin/incidents',
      refresh: i.resolved ? undefined : 20,
      body: `<p><a href="/admin/incidents">← All incidents</a></p>
      <h1>SOS: ${esc(i.name)} ${incidentBadge(i)}</h1>
      <p class="muted">Started ${esc(time(i.createdAt))} (${ago(i.createdAt)})${i.resolvedAt ? ` · ended ${esc(time(i.resolvedAt))}` : ''} · <a href="/i/${esc(i.id)}" target="_blank" rel="noopener">contacts' view</a></p>
      <div class="two">
        <div class="card"><h2 style="margin-top:0">Last known location</h2>
          <p>${place(l)}${l?.accuracy ? ` <span class="muted">±${Math.round(l.accuracy)} m</span>` : ''}<br>${l ? `<span class="muted">Updated ${esc(time(l.at))}</span>` : ''}</p>
          ${l ? `<a href="${mapsUrl(l)}" target="_blank" rel="noopener">Open in Google Maps</a>` : ''}
          <h2>Emergency contacts</h2>
          <ul>${i.phones.map((p) => `<li><a href="tel:${esc(p)}">${esc(p)}</a></li>`).join('')}</ul>
        </div>
        <div class="card"><h2 style="margin-top:0">Nearest police stations</h2>
          ${i.stations?.length ? `<ol>${i.stations.map((s) => `<li>${esc(s.name)} · ${esc(s.distanceKm)} km ${s.phone ? `· <a href="tel:${esc(s.phone)}">${esc(s.phone)}</a>` : ''} · <a href="${mapsUrl(s)}" target="_blank" rel="noopener">map</a></li>`).join('')}</ol>` : '<p class="muted">None found.</p>'}
          ${!i.resolved ? `<h2>Close incident</h2><p class="muted">Use for false alarms or when the person is confirmed safe. Contacts are not texted.</p>
          <form method="post" action="/admin/incidents/${esc(i.id)}/close" onsubmit="return confirm('Close this SOS?')"><button class="danger">Close incident</button></form>` : ''}
        </div>
      </div>
      <h2>Audio recordings (${i.audio.length})</h2>
      ${i.audio.length ? `<ol>${i.audio.map((a) => `<li><span class="muted">${esc(time(a.at))}</span><br><audio controls preload="none" src="/media/${esc(a.file)}"></audio></li>`).join('')}</ol>` : '<p class="muted">No clips yet.</p>'}
      ${ride ? `<h2>Vehicle photos (ride ${ride.plate ? `· plate <b>${esc(ride.plate)}</b>` : ''})</h2>${photosHtml(ride.photos)}` : ''}
      <h2>Location history (${i.locations.length})</h2>
      ${i.locations.length ? `<table><thead><tr><th>Time</th><th>Location</th></tr></thead><tbody>${i.locations
        .slice()
        .reverse()
        .map((p) => `<tr><td>${esc(time(p.at))}</td><td><a href="${mapsUrl(p)}" target="_blank" rel="noopener">${place(p)}</a></td></tr>`)
        .join('')}</tbody></table>` : '<p class="muted">No location received.</p>'}
      ${notesHtml(i.notes, `/admin/incidents/${esc(i.id)}/note`)}`,
    });
  });

  r.post('/incidents/:id/note', async (req, res) => {
    const text = String(req.body.note || '').trim().slice(0, 1000);
    if (text) await db.update('incidents', req.params.id, (i) => void (i.notes = [...(i.notes || []), { at: Date.now(), text }]));
    res.redirect(`/admin/incidents/${encodeURIComponent(req.params.id)}`);
  });

  r.post('/incidents/:id/close', async (req, res) => {
    await db.update('incidents', req.params.id, (i) => {
      if (i.resolved) return;
      i.resolved = true;
      i.resolvedAt = Date.now();
      i.closedBy = 'admin';
    });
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
        <a href="/admin/reports.csv">⬇ Export CSV</a><span class="muted">${rows.length} shown${rows.length > 300 ? ' (latest 300)' : ''}</span></form>
      ${rows.length ? reportTable(rows.slice(0, 300)) : '<p class="muted">No reports match.</p>'}`,
    });
  });

  r.get('/reports.csv', (_req, res) => {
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
          <form class="inline" method="post" action="/admin/reports/${esc(x.id)}/status">
            <select name="status">${Object.entries(REPORT_STATUSES).map(([k, v]) => `<option value="${k}" ${k === s ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
            <button>Update</button></form>
          ${x.statusHistory?.length ? `<ul class="notes">${x.statusHistory.map((h) => `<li>${esc(REPORT_STATUSES[h.status])} <span class="muted">· ${esc(time(h.at))}</span></li>`).join('')}</ul>` : ''}
        </div>
      </div>
      <h2>Photos (${x.photos?.length || 0})</h2>${photosHtml(x.photos)}
      <h2>Audio</h2>${x.audio ? `<audio controls preload="none" src="/media/${esc(x.audio)}"></audio>` : '<p class="muted">No audio.</p>'}
      ${notesHtml(x.notes, `/admin/reports/${esc(x.id)}/note`)}`,
    });
  });

  r.post('/reports/:id/status', async (req, res) => {
    const status = req.body.status;
    if (REPORT_STATUSES[status]) {
      await db.update('reports', req.params.id, (x) => {
        if (reportStatus(x) === status) return;
        x.status = status;
        x.statusHistory = [...(x.statusHistory || []), { at: Date.now(), status }];
      });
    }
    res.redirect(`/admin/reports/${encodeURIComponent(req.params.id)}`);
  });

  r.post('/reports/:id/note', async (req, res) => {
    const text = String(req.body.note || '').trim().slice(0, 1000);
    if (text) await db.update('reports', req.params.id, (x) => void (x.notes = [...(x.notes || []), { at: Date.now(), text }]));
    res.redirect(`/admin/reports/${encodeURIComponent(req.params.id)}`);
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
        .map((i) => ({ t: 'sos', lat: i.locations[0].lat, lng: i.locations[0].lng, title: `SOS: ${i.name}`, when: time(i.createdAt), href: `/admin/incidents/${i.id}`, active: !i.resolved })),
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

  return r;
}
