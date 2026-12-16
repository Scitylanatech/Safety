// Server-rendered pages that SOS contacts open from the SMS link. No login: the
// unguessable id in the URL is the access token, so never list or index these.

import { iconLinks, markSvg } from './brand.js';
import { EMERGENCY_TYPES, GENDERS, WATCH_SITUATIONS } from './emergency.js';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const mapsUrl = (l) => `https://www.google.com/maps?q=${l.lat},${l.lng}`;
const time = (t) => new Date(t).toLocaleString('en-NG', { timeZone: 'Africa/Lagos' });

function layout(title, body, { refresh } = {}) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
${refresh ? `<meta http-equiv="refresh" content="${refresh}">` : ''}
<title>${esc(title)}</title>
${iconLinks}
<style>
  :root{color-scheme:light dark;--red:#d92d20;--muted:#667085;--navy:#0e1a2b}
  body{font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;padding:16px;max-width:720px;margin-inline:auto}
  h1{font-size:1.4rem;margin:.2em 0}
  .brand{display:flex;align-items:center;gap:8px;font-weight:700;font-size:1.1rem;letter-spacing:-.02em;margin-bottom:12px}
  .banner{background:var(--red);color:#fff;padding:14px 16px;border-radius:10px;font-weight:600}
  .ok{background:#12b76a}
  .facts{margin:12px 0 0;padding:0;list-style:none}.facts li{margin:0 0 4px}
  section{margin-top:20px}
  h2{font-size:1rem;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);margin:0 0 8px}
  a.btn{display:inline-block;padding:10px 14px;border-radius:8px;background:var(--navy);color:#fff;text-decoration:none;margin:4px 6px 4px 0}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
  .grid figure{margin:0}.grid img{width:100%;border-radius:8px;display:block}
  figcaption,.muted{color:var(--muted);font-size:.85rem}
  li{margin-bottom:8px} audio{width:100%}
  @media (prefers-color-scheme:dark){a.btn{background:#3ee6b5;color:#0b1220}}
</style></head><body><div class="brand">${markSvg(26)}safeng</div>${body}</body></html>`;
}

function photosHtml(photos = []) {
  if (!photos.length) return '<p class="muted">No photos.</p>';
  return `<div class="grid">${photos
    .map(
      (p) => `<figure><a href="/media/${esc(p.file)}"><img src="/media/${esc(p.file)}" alt="${esc(p.label)}"></a>
      <figcaption>${esc(p.label)} · ${esc(time(p.takenAt))}${p.location ? ` · <a href="${mapsUrl(p.location)}">map</a>` : ''}</figcaption></figure>`,
    )
    .join('')}</div>`;
}

export function incidentPage(inc, ride, watch) {
  const last = inc.locations[inc.locations.length - 1];
  const missed = inc.type === 'missed_checkin';
  const headline = inc.resolved
    ? missed
      ? `${esc(inc.name)} checked in and is safe (${esc(time(inc.resolvedAt))})`
      : `${esc(inc.name)} marked themselves SAFE at ${esc(time(inc.resolvedAt))}`
    : missed
      ? `⚠️ ${esc(inc.name)} missed a safety check-in`
      : `🚨 SOS from ${esc(inc.name)}`;
  const facts = [
    inc.type && !missed ? `<li><strong>What's happening:</strong> ${esc(EMERGENCY_TYPES[inc.type])}</li>` : '',
    inc.gender && inc.gender !== 'unspecified' ? `<li><strong>Gender:</strong> ${esc(GENDERS[inc.gender])}</li>` : '',
    watch ? `<li><strong>Safety watch:</strong> ${esc(WATCH_SITUATIONS[watch.situation] || 'Other')}${watch.note ? `: ${esc(watch.note)}` : ''} <span class="muted">(started ${esc(time(watch.createdAt))}${watch.deadline && missed ? `, check-in was due ${esc(time(watch.deadline))}` : ''})</span></li>` : '',
  ].join('');
  const body = `
  <div class="banner ${inc.resolved ? 'ok' : ''}">${headline}</div>
  ${facts ? `<ul class="facts">${facts}</ul>` : ''}
  <p class="muted">Started ${esc(time(inc.createdAt))}. This page refreshes every 15 seconds.</p>

  <section><h2>Last known location</h2>
    ${last ? `<p>${esc(last.address || `${last.lat}, ${last.lng}`)}<br><span class="muted">Updated ${esc(time(last.at))}${last.accuracy ? ` · ±${Math.round(last.accuracy)} m` : ''}</span></p>
    <a class="btn" href="${mapsUrl(last)}">Open in Google Maps</a>` : '<p class="muted">Location not available.</p>'}
  </section>

  <section><h2>Nearest police stations</h2>
    ${inc.stations?.length ? `<ol>${inc.stations
      .map((s) => `<li><strong>${esc(s.name)}</strong> · ${esc(s.distanceKm)} km<br>
        ${s.phone ? `<a class="btn" href="tel:${esc(s.phone)}">Call ${esc(s.phone)}</a>` : ''}
        <a class="btn" href="${mapsUrl(s)}">Directions</a></li>`)
      .join('')}</ol>` : '<p class="muted">None found nearby.</p>'}
    <p>Emergency lines: <a href="tel:112">112</a> · <a href="tel:199">199</a></p>
  </section>

  ${missed && !inc.audio.length ? '' : `<section><h2>Audio recordings (${inc.audio.length})</h2>
    ${inc.audio.length ? `<ol>${inc.audio
      .map((a) => `<li><span class="muted">${esc(time(a.at))}</span><br><audio controls preload="none" src="/media/${esc(a.file)}"></audio></li>`)
      .join('')}</ol>` : '<p class="muted">Waiting for the first recording…</p>'}
  </section>`}

  ${ride ? `<section><h2>Vehicle photos taken before the ride</h2>
    ${ride.plate ? `<p>Plate number: <strong>${esc(ride.plate)}</strong></p>` : ''}
    ${ride.notes ? `<p>${esc(ride.notes)}</p>` : ''}
    ${photosHtml(ride.photos)}</section>` : ''}

  ${inc.locations.length > 1 ? `<section><h2>Location history</h2><ol>${inc.locations
    .slice()
    .reverse()
    .map((l) => `<li><a href="${mapsUrl(l)}">${esc(l.address || `${l.lat}, ${l.lng}`)}</a> <span class="muted">${esc(time(l.at))}</span></li>`)
    .join('')}</ol></section>` : ''}`;
  return layout(`${missed ? 'Missed check-in' : 'SOS'}: ${inc.name}`, body, { refresh: inc.resolved ? undefined : 15 });
}

export function ridePage(ride) {
  const body = `<h1>${esc(ride.name)} is on a ride</h1>
  <p class="muted">Shared ${esc(time(ride.createdAt))}${ride.startLocation ? ` from <a href="${mapsUrl(ride.startLocation)}">${esc(ride.startLocation.address || 'this location')}</a>` : ''}.</p>
  ${ride.plate ? `<p>Plate number: <strong>${esc(ride.plate)}</strong></p>` : ''}
  ${ride.notes ? `<p>${esc(ride.notes)}</p>` : ''}
  ${photosHtml(ride.photos)}`;
  return layout(`Ride: ${ride.name}`, body);
}
