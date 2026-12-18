// Server-rendered pages that SOS contacts open from the SMS link. No login: the
// unguessable id in the URL is the access token, so never list or index these.

import { iconLinks, markSvg } from './brand.js';
import { pageFor } from './pageText.js';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const mapsUrl = (l) => `https://www.google.com/maps?q=${l.lat},${l.lng}`;

export function layout(title, body, { refresh, lang = 'en', index = false } = {}) {
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${index ? '' : '<meta name="robots" content="noindex,nofollow">'}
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
  li{margin-bottom:8px} audio{width:100%} video.clip{width:100%;max-width:480px;border-radius:10px;background:#000;display:block}
  @media (prefers-color-scheme:dark){a.btn{background:#3ee6b5;color:#0b1220}}
</style></head><body><div class="brand">${markSvg(26)}safeng</div>${body}</body></html>`;
}

function photosHtml(photos = [], { t, time }) {
  if (!photos.length) return `<p class="muted">${esc(t('noPhotos'))}</p>`;
  return `<div class="grid">${photos
    .map(
      (p) => `<figure><a href="/media/${esc(p.file)}"><img src="/media/${esc(p.file)}" alt="${esc(p.label)}"></a>
      <figcaption>${esc(p.label)} · ${esc(time(p.takenAt))}${p.location ? ` · <a href="${mapsUrl(p.location)}">${esc(t('map'))}</a>` : ''}</figcaption></figure>`,
    )
    .join('')}</div>`;
}

export function incidentPage(inc, ride, watch) {
  const tr = pageFor(inc);
  const { t, time } = tr;
  const name = esc(inc.name);
  const last = inc.locations[inc.locations.length - 1];
  const missed = inc.type === 'missed_checkin';
  const headline = inc.resolved
    ? t(missed ? 'safeMissed' : 'safe', { name, time: esc(time(inc.resolvedAt)) })
    : t(missed ? 'missed' : 'sos', { name });
  const watchWhen = watch
    ? [t('watchStarted', { time: time(watch.createdAt) }), watch.deadline && missed ? t('watchDue', { time: time(watch.deadline) }) : ''].filter(Boolean).join(', ')
    : '';
  const facts = [
    inc.type && !missed ? `<li><strong>${esc(t('happening'))}</strong> ${esc(t(`type.${inc.type}`))}</li>` : '',
    inc.gender && inc.gender !== 'unspecified' ? `<li><strong>${esc(t('gender'))}</strong> ${esc(t(`gender.${inc.gender}`))}</li>` : '',
    watch ? `<li><strong>${esc(t('watch'))}</strong> ${esc(t(`sit.${watch.situation}`))}${watch.note ? `: ${esc(watch.note)}` : ''} <span class="muted">(${esc(watchWhen)})</span></li>` : '',
  ].join('');
  // The local emergency numbers the app sent; Nigeria's when the alert didn't say.
  const numbers = inc.emergency ? [...new Set([inc.emergency, inc.emergencyPolice].filter(Boolean))] : ['112', '199'];
  const body = `
  <div class="banner ${inc.resolved ? 'ok' : ''}">${headline}</div>
  ${facts ? `<ul class="facts">${facts}</ul>` : ''}
  <p class="muted">${esc(t('started', { time: time(inc.createdAt) }))}</p>

  <section><h2>${esc(t('lastLoc'))}</h2>
    ${last ? `<p>${esc(last.address || `${last.lat}, ${last.lng}`)}<br><span class="muted">${esc(t('updated', { time: time(last.at) }))}${last.accuracy ? ` · ±${Math.round(last.accuracy)} m` : ''}</span></p>
    <a class="btn" href="${mapsUrl(last)}">${esc(t('openMaps'))}</a>` : `<p class="muted">${esc(t('noLoc'))}</p>`}
  </section>

  <section><h2>${esc(t('police'))}</h2>
    ${inc.stations?.length ? `<ol>${inc.stations
      .map((s) => `<li><strong>${esc(s.name)}</strong> · ${esc(s.distanceKm)} km<br>
        ${s.phone ? `<a class="btn" href="tel:${esc(s.phone)}">${esc(t('call', { phone: s.phone }))}</a>` : ''}
        <a class="btn" href="${mapsUrl(s)}">${esc(t('directions'))}</a></li>`)
      .join('')}</ol>` : `<p class="muted">${esc(t('noPolice'))}</p>`}
    <p>${esc(t('lines'))} ${numbers.map((n) => `<a href="tel:${esc(n)}">${esc(n)}</a>`).join(' · ')}</p>
  </section>

  ${missed && !inc.audio.length ? '' : `<section><h2>${esc(t('audio', { n: inc.audio.length }))}</h2>
    ${inc.audio.length ? `<ol>${inc.audio
      .map((a) => `<li><span class="muted">${esc(time(a.at))}</span><br>${mediaPlayer(a)} <a href="/media/${esc(a.file)}" download>${esc(t('download'))}</a></li>`)
      .join('')}</ol>` : `<p class="muted">${esc(t('waitingAudio'))}</p>`}
  </section>`}

  ${ride ? `<section><h2>${esc(t('vehicle'))}</h2>
    ${ride.plate ? `<p>${esc(t('plate'))} <strong>${esc(ride.plate)}</strong></p>` : ''}
    ${ride.notes ? `<p>${esc(ride.notes)}</p>` : ''}
    ${photosHtml(ride.photos, tr)}</section>` : ''}

  ${watch?.photos?.length ? `<section><h2>${esc(t('watchPhotos'))}</h2>
    <details><summary class="btn">${esc(t('showPhotos', { n: watch.photos.length }))}</summary>
    ${photosHtml(watch.photos.map((p) => ({ ...p, label: [t(`wkind.${p.kind}`), p.caption].filter(Boolean).join(': ') })), tr)}</details></section>` : ''}

  ${inc.locations.length > 1 ? `<section><h2>${esc(t('history'))}</h2><ol>${inc.locations
    .slice()
    .reverse()
    .map((l) => `<li><a href="${mapsUrl(l)}">${esc(l.address || `${l.lat}, ${l.lng}`)}</a> <span class="muted">${esc(time(l.at))}</span></li>`)
    .join('')}</ol></section>` : ''}`;
  return layout(t(missed ? 'titleMissed' : 'titleSos', { name: inc.name }), body, { refresh: inc.resolved ? undefined : 15, lang: tr.lang });
}

export function ridePage(ride) {
  const tr = pageFor(ride);
  const { t, time } = tr;
  const from = ride.startLocation
    ? t('sharedFrom', {
        time: esc(time(ride.createdAt)),
        place: `<a href="${mapsUrl(ride.startLocation)}">${esc(ride.startLocation.address || t('thisLocation'))}</a>`,
      })
    : esc(t('shared', { time: time(ride.createdAt) }));
  const body = `<h1>${esc(t('onRide', { name: ride.name }))}</h1>
  <p class="muted">${from}</p>
  ${ride.plate ? `<p>${esc(t('plate'))} <strong>${esc(ride.plate)}</strong></p>` : ''}
  ${ride.notes ? `<p>${esc(ride.notes)}</p>` : ''}
  ${photosHtml(ride.photos, tr)}`;
  return layout(t('titleRide', { name: ride.name }), body, { lang: tr.lang });
}

/** An SOS clip: a video player for video with sound, an audio player for sound only. */
export function mediaPlayer(a) {
  const src = `/media/${esc(a.file)}`;
  return a.video
    ? `<video class="clip" controls playsinline preload="metadata" src="${src}#t=0.1"></video>`
    : `<audio controls preload="none" src="${src}"></audio>`;
}
