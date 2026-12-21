// Server-rendered pages that SOS contacts open from the SMS link. No login: the
// unguessable id in the URL is the access token, so never list or index these.

import { iconLinks, markSvg } from './brand.js';
import { pageFor } from './pageText.js';
import { policeSearchUrl } from './police.js';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const mapsUrl = (l) => `https://www.google.com/maps?q=${l.lat},${l.lng}`;

export function layout(title, body, { refresh, noScriptRefresh, lang = 'en', index = false } = {}) {
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${index ? '' : '<meta name="robots" content="noindex,nofollow">'}
${refresh ? `<meta http-equiv="refresh" content="${refresh}">` : ''}
${noScriptRefresh ? `<noscript><meta http-equiv="refresh" content="${noScriptRefresh}"></noscript>` : ''}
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
  .live-map{height:320px;border-radius:10px;margin:8px 0;z-index:0}
  .live{color:#12b76a;font-weight:600}.stale{color:#b54708;font-weight:600}
  @media (prefers-color-scheme:dark){a.btn{background:#3ee6b5;color:#0b1220}.stale{color:#fdb022}}
</style></head><body><div class="brand">${markSvg(26)}safeng</div>${body}</body></html>`;
}

/**
 * Live location: an OpenStreetMap map with the person's position, accuracy circle and trail. It polls
 * `liveUrl` every few seconds and moves the marker; if anything else on the page changed (version), it
 * reloads. Without JavaScript the page falls back to refreshing itself.
 */
function liveMap(points, { t, time, tz }, { liveUrl, live, version, endedText }) {
  const last = points[points.length - 1];
  const words = { liveNow: t('liveNow'), agoSec: t('agoSec'), agoMin: t('agoMin'), agoHr: t('agoHr'), stale: t('stale'), liveOff: t('liveOff') };
  const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
  return `<section><h2>${esc(t(live ? 'liveTitle' : 'lastLoc'))}</h2>
  ${endedText ? `<p class="muted">${endedText}</p>` : ''}
  <p id="live-status" class="${live ? 'live' : 'muted'}">${last ? esc(live ? t('updated', { time: time(last.at) }) : t('liveOff')) : esc(t('noLoc'))}</p>
  <div id="live-map" class="live-map" hidden></div>
  <p id="live-addr">${last ? esc(last.address || `${last.lat}, ${last.lng}`) : ''}${last?.accuracy ? ` <span class="muted">· ±${Math.round(last.accuracy)} m</span>` : ''}</p>
  <a class="btn" id="live-gmaps" href="${last ? mapsUrl(last) : '#'}" ${last ? '' : 'hidden'}>${esc(t('openMaps'))}</a>
  ${live ? `<p class="muted">${esc(t('liveHint'))}</p>` : ''}
  </section>
  <link rel="stylesheet" href="/vendor/leaflet/leaflet.css">
  <script>
  (function () {
    var W = ${json(words)}, live = ${live ? 'true' : 'false'}, version = ${json(version)}, url = ${json(liveUrl)}, tz = ${json(tz)};
    var pts = ${json(points.slice(-400).map((l) => [l.lat, l.lng, l.accuracy || 0, l.at]))};
    var STALE = 2 * 60 * 1000, map, marker, circle, line, fitted = false, lastAt = 0;
    var $ = function (id) { return document.getElementById(id); };
    function fill(s, v) { for (var k in v) s = s.split('{' + k + '}').join(v[k]); return s; }
    function ago(ms) { var s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? fill(W.agoSec, { n: s }) : s < 3600 ? fill(W.agoMin, { n: Math.round(s / 60) }) : fill(W.agoHr, { n: Math.round(s / 3600) }); }
    function clock(at) { // the sender's local time, like every other time on this page
      try { return new Date(at).toLocaleTimeString([], { timeZone: tz, hour: '2-digit', minute: '2-digit' }); }
      catch (e) { return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } }
    function status() {
      var el = $('live-status'); if (!el || !lastAt) return;
      var old = Date.now() - lastAt > STALE;
      el.className = !live ? 'muted' : old ? 'stale' : 'live';
      el.textContent = !live ? W.liveOff : old ? fill(W.stale, { time: clock(lastAt) }) : fill(W.liveNow, { ago: ago(Date.now() - lastAt) });
    }
    var trail = [];
    // Text, link and status work on their own; the map is drawn once its library has loaded.
    function draw(list, address) {
      if (!list.length) return;
      trail = list;
      var p = list[list.length - 1];
      lastAt = p[3];
      $('live-gmaps').hidden = false;
      $('live-gmaps').href = 'https://www.google.com/maps?q=' + p[0] + ',' + p[1];
      $('live-addr').textContent = (address || (p[0] + ', ' + p[1])) + (p[2] ? ' · ±' + Math.round(p[2]) + ' m' : '');
      status();
      drawMap();
    }
    function drawMap() {
      if (!trail.length || !window.L) return;
      var p = trail[trail.length - 1], ll = [p[0], p[1]], list = trail;
      $('live-map').hidden = false;
      if (!map) {
        map = L.map('live-map', { scrollWheelZoom: false });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
        line = L.polyline([], { color: '#d92d20', weight: 4, opacity: 0.6 }).addTo(map);
        circle = L.circle(ll, { radius: 0, color: '#d92d20', weight: 1, fillOpacity: 0.12 }).addTo(map);
        marker = L.circleMarker(ll, { radius: 9, color: '#fff', weight: 3, fillColor: '#d92d20', fillOpacity: 1 }).addTo(map);
      }
      line.setLatLngs(list.map(function (q) { return [q[0], q[1]]; }));
      marker.setLatLng(ll); circle.setLatLng(ll); circle.setRadius(p[2] || 0);
      if (!fitted) { map.setView(ll, 16); fitted = true; }
      else if (!map.getBounds().pad(-0.2).contains(ll)) map.panTo(ll); // follow them, but let people zoom and look around
    }
    function poll() {
      fetch(url, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (!d) return;
        if (d.version !== version) return location.reload(); // new recording, marked safe, ride ended…
        live = d.live;
        draw(d.points.map(function (q) { return [q.lat, q.lng, q.accuracy || 0, q.at]; }), d.address);
      }).catch(function () {}).then(function () { if (live) setTimeout(poll, document.hidden ? 20000 : 5000); });
    }
    var lib = document.createElement('script');
    lib.src = '/vendor/leaflet/leaflet.js';
    lib.async = true;
    lib.onload = drawMap;
    document.head.appendChild(lib);
    draw(pts, ${json(last?.address || '')});
    setInterval(status, 1000);
    if (live) setTimeout(poll, 5000);
  })();
  </script>`;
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
  const lastPoint = inc.locations?.[inc.locations.length - 1];
  const numbers = inc.emergency ? [...new Set([inc.emergency, inc.emergencyPolice].filter(Boolean))] : ['112', '199'];
  const body = `
  <div class="banner ${inc.resolved ? 'ok' : ''}">${headline}</div>
  ${facts ? `<ul class="facts">${facts}</ul>` : ''}
  <p class="muted">${esc(t('started', { time: time(inc.createdAt) }))}</p>

  ${liveMap(inc.locations, tr, { liveUrl: `/i/${inc.id}/live`, live: !inc.resolved, version: `${inc.audio.length}|${inc.resolved ? 1 : 0}|${inc.type || ''}` })}

  <section><h2>${esc(t('police'))}</h2>
    ${inc.stations?.length ? `<ol>${inc.stations
      .map((s) => `<li><strong>${esc(s.name)}</strong> · ${esc(s.distanceKm)} km<br>
        ${s.phone ? `<a class="btn" href="tel:${esc(s.phone)}">${esc(t('call', { phone: s.phone }))}</a>` : ''}
        <a class="btn" href="${mapsUrl(s)}">${esc(t('directions'))}</a></li>`)
      .join('')}</ol>` : `<p class="muted">${esc(t('noPolice'))}</p>${lastPoint ? `<p><a class="btn" href="${policeSearchUrl(lastPoint)}">${esc(t('policeSearch'))}</a></p>` : ''}`}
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
    .slice(-20) // the map shows the whole trail; the list only the latest places
    .reverse()
    .map((l) => `<li><a href="${mapsUrl(l)}">${esc(l.address || `${l.lat}, ${l.lng}`)}</a> <span class="muted">${esc(time(l.at))}</span></li>`)
    .join('')}</ol></section>` : ''}`;
  return layout(t(missed ? 'titleMissed' : 'titleSos', { name: inc.name }), body, { noScriptRefresh: inc.resolved ? undefined : 15, lang: tr.lang });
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
  ${liveMap(ride.locations || (ride.startLocation ? [ride.startLocation] : []), tr, {
    liveUrl: `/r/${ride.id}/live`,
    live: !ride.endedAt,
    version: ride.endedAt ? 'ended' : 'on',
    endedText: ride.endedAt ? esc(t('arrived', { name: ride.name, time: time(ride.endedAt) })) : '',
  })}
  ${photosHtml(ride.photos, tr)}`;
  return layout(t('titleRide', { name: ride.name }), body, { noScriptRefresh: ride.endedAt ? undefined : 20, lang: tr.lang });
}

/** An SOS clip: a video player for video with sound, an audio player for sound only. */
export function mediaPlayer(a) {
  const src = `/media/${esc(a.file)}`;
  return a.video
    ? `<video class="clip" controls playsinline preload="metadata" src="${src}#t=0.1"></video>`
    : `<audio controls preload="none" src="${src}"></audio>`;
}
