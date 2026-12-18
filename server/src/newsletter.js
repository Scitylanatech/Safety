// Morning newsletter: every day a few signed-in users, picked worldwide, get a short prayer, a reminder,
// safety tips from every continent and how to donate, at 7 am in their own time zone.
// People who were emailed least recently go first, picked at random among equals, so everyone gets a turn.
// Every email has a one-click unsubscribe link; users can also switch it off in Settings.
import crypto from 'node:crypto';
import * as db from './db.js';
import { PUBLIC_BASE } from './brand.js';
import { donateInfo } from './donate.js';
import { sendEmail } from './mail.js';

const DEFAULTS = { paused: false, hour: 7, count: 30 };
const CHECK_EVERY = 5 * 60_000;

// Short, simple prayers that people of different faiths, anywhere in the world, can say along with.
export const PRAYERS = [
  'Lord, watch over us as we go out today. Keep us safe on the road, at work and at home, and bring us back to our loved ones in peace.',
  'Almighty God, protect every traveller today. Guide the drivers, guard the passengers, and let no evil come near our journeys.',
  'Father, give us wisdom to see danger before it comes, courage to speak up, and peace in our hearts all day long.',
  'Lord, cover our families with your protection. Keep our children safe in school and our parents safe wherever they go.',
  'God of mercy, comfort everyone who is afraid this morning. Be their shield, and send help to anyone in danger today.',
  'Lord, bless the hands that help others. Make us good neighbours who look out for one another.',
  'Almighty God, let every vehicle we enter today be safe, and every person we meet be kind. Turn away every evil plan.',
  'Father, thank you for a new day. Guide our steps, guard our lives and fill our homes with peace.',
  'Lord, protect our nation. Give our leaders wisdom, our security forces strength, and our communities unity.',
  'God, keep us alert and calm. When trouble comes, help us think clearly and find help quickly.',
  'Lord, we commit this day into your hands. Keep us from accidents, from violence and from every harm.',
  'Almighty God, heal those who have been hurt, comfort those who have lost loved ones, and bring justice and peace.',
  'Father, give rest to the weary and strength to the weak. Carry us through every challenge today.',
  'Lord, protect women and girls, men and boys, young and old. Let everyone walk our streets without fear.',
  'God of peace, let love be stronger than hatred in our land, and let our homes be places of safety.',
  'Lord, as we go out and come in today, be with us. Let your angels watch over us on every road.',
  'Almighty God, give us good judgement in the people we trust and the places we go. Keep us out of harm’s way.',
  'Father, bless our work and our studies. Let us return home safely tonight, full of thanks.',
  'Lord, remember everyone travelling long distances today. Bring them safely to where they are going.',
  'God, make us brave enough to help others and wise enough to stay safe while we do.',
  'Lord, thank you for friends and family who care for us. Protect them as they protect us.',
  'Almighty God, turn every danger away from our path today and replace fear with peace.',
  'Father, watch over us in the night and in the day, in the market and on the road, at home and away.',
  'Lord, give strength to everyone who works to keep us safe. Protect them as they protect others.',
  'God of all, unite our communities so that no one is ever alone in danger.',
  'Lord, guard our phones, our homes and our hearts. Keep us safe from deceit and from every trap.',
  'Almighty God, let today be a day of good news, safe journeys and peaceful returns.',
  'Father, we pray for those who are missing or in danger. Bring them home safely, and comfort their families.',
  'Lord, help us to be patient on the road, kind to strangers and careful in every choice we make.',
  'God, thank you for life. Help us to protect it, to value it, and to share your peace with everyone we meet.',
  'Lord, let your peace go before us today and your protection follow behind us.',
];

// Said every day after the prayer.
export const REMINDER =
  'Stay alert today wherever you go. If you see a crime or anything suspicious, report it in SafeNg: your report helps keep everyone safe. If you are ever in danger, hold the SOS button.';

export const TIPS = [
  'Before you enter any car or bus, take a photo of the number plate. SafeNg can read it for you.',
  'Share your trip with someone you trust. Start a ride in SafeNg so your contacts have the car photos.',
  'Sit behind the driver, not beside them, when you take a taxi or bus.',
  'If the bus or car has too many passengers who seem to know each other, wait for the next one.',
  'Keep your phone charged before you leave home. A dead phone cannot call for help.',
  'Try Test SOS once in a while to make sure your contacts really get your alerts.',
  'Add an email for each SOS contact, so your alert reaches them even when text messages fail.',
  'Going somewhere new or meeting someone for the first time? Start a Safety watch with a check-in time.',
  'Never tell strangers where you are going or when you will be home alone.',
  'Avoid empty bus stops at night. Wait where there are people and light.',
  'If something feels wrong, trust your feeling. Get out and move to a busy, well-lit place.',
  'Save your local emergency and police numbers in your phone, and learn them by heart.',
  'Set a code phrase for voice alerts in SafeNg, so you can raise an SOS without touching your phone.',
  'Do not share your SafeNg verification code with anyone. The SafeNg team will never ask for it.',
  'Lock your doors as soon as you get into your own car, and keep the windows up in traffic.',
  'Teach your children your phone number and a safe word only your family knows.',
  'Keep valuables out of sight when you walk or ride. Phones in hands attract thieves.',
  'Let your SOS contacts know they are your contacts, so they are ready to act if you need them.',
  'Report crimes and suspicious activity in SafeNg. Your report helps keep others safe.',
  'Use well-known ride apps or registered transport where you can, and check the car matches the booking.',
  'If you are followed, go into a shop, a place of worship or a police station, and call for help.',
  'Don’t accept drinks or food from strangers on public transport.',
  'Keep a small amount of cash and your ID separate from your phone and wallet.',
  'When you arrive safely, check in, so your contacts know you are fine.',
  'Join "Help people near me" in SafeNg Settings and be part of the shared security force.',
  'Agree on a meeting point with your family in case you get separated.',
  'Stay off your phone when walking through busy or unfamiliar places. Keep your eyes up.',
  'If a driver changes the route without reason, ask why, and be ready to raise an SOS.',
  'Keep your SOS contacts up to date. Change them if someone changes their number.',
  'Look out for elderly people and children around you. A kind eye prevents a lot of harm.',
  'Invite a friend to SafeNg today. The more of us there are, the safer we all are.',
];

// One tip a day from each continent, so everyone learns how to stay safe at home and when they travel.
export const CONTINENTS = {
  Africa: [
    'In many cities, unregistered minibuses and taxis are used for "one-chance" robberies. Photograph the plate before you board.',
    'Criminals sometimes pose as bus or ride drivers. Check that the car and plate match before you get in.',
    'Keep your phone out of sight in traffic: snatching through open car windows is common in big cities.',
    'Avoid ATMs on empty streets after dark. Use ones inside banks or shopping centres.',
    'At night, wait for transport at busy, well-lit parks and stations, not at quiet roadside stops.',
  ],
  Asia: [
    'In crowded trains and markets, keep your bag in front of you. Pickpockets work in busy places.',
    'At airports and stations, use official taxi ranks or ride apps, not drivers who approach you.',
    'Beware of calls and messages pretending to be the police, your bank or a delivery company.',
    'Keep a photo of your passport or ID on your phone in case it is lost or stolen.',
    'Travelling alone at night? Use women-only carriages where they exist, or sit near the driver.',
  ],
  Europe: [
    'Pickpockets often work in pairs at tourist spots and on metros: one distracts you, the other steals.',
    'Phones are often snatched by thieves on bikes and scooters. Step back from the kerb when you use yours.',
    'Late at night, sit near the driver or in a busy carriage on buses and trains.',
    'Watch your drink in bars and clubs, and never leave it alone.',
    '112 reaches emergency services in every EU country, from any phone.',
  ],
  'North America': [
    'Before you get into a ride-share car, check the plate, the car and the driver’s name.',
    'Never leave bags or phones visible in a parked car. A break-in takes seconds.',
    '911 reaches emergency services across the United States and Canada.',
    'In car parks at night, have your keys ready and look around before you get in.',
    'Be careful when strangers ask for help near ATMs or petrol stations: it can be a distraction.',
  ],
  'South America': [
    '"Express kidnappings", where people are forced to withdraw cash, happen in some cities. Use registered taxis or ride apps.',
    'Carry only what you need for the day and leave valuables at home.',
    'Phones are often snatched on buses and through car windows. Keep yours out of sight.',
    'Ask locals or your host which areas to avoid after dark.',
    'If someone spills something on you and offers to help, hold on to your bag: it is a common trick.',
  ],
  Oceania: [
    'The emergency number is 000 in Australia and 111 in New Zealand. Save the one for where you are.',
    'Beaches and parks get quiet at night. Walk in groups and stay in lit areas.',
    'Lock your car and keep valuables out of sight, even in quiet towns.',
    'Plan your way home before a night out, especially where public transport stops early.',
    'Going hiking or somewhere remote? Tell someone your route and when you will be back.',
  ],
};
const SOUTH_AMERICA = /^America\/(Argentina|Sao_Paulo|Buenos_Aires|Santiago|Lima|Bogota|Caracas|La_Paz|Montevideo|Asuncion|Guayaquil|Manaus|Belem|Fortaleza|Recife|Bahia|Maceio|Araguaina|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Eirunepe|Santarem|Noronha|Cayenne|Paramaribo|Guyana|Punta_Arenas)/;
/** Which continent a time zone is on (for ordering the world tips). */
export function continentOf(tz = '') {
  if (tz.startsWith('Africa/')) return 'Africa';
  if (tz.startsWith('Europe/') || tz.startsWith('Atlantic/Reykjavik') || tz.startsWith('Atlantic/Canary') || tz.startsWith('Atlantic/Madeira') || tz.startsWith('Atlantic/Azores')) return 'Europe';
  if (tz.startsWith('Asia/') || tz.startsWith('Indian/')) return 'Asia';
  if (tz.startsWith('Australia/') || tz.startsWith('Pacific/')) return 'Oceania';
  if (tz.startsWith('America/')) return SOUTH_AMERICA.test(tz) ? 'South America' : 'North America';
  return null;
}
/** Today's tip from each continent, the reader's own continent first. */
export function worldTips(day, tz) {
  const i = dayIndex(day);
  const home = continentOf(tz);
  const names = Object.keys(CONTINENTS).sort((a, b) => (b === home) - (a === home));
  return names.map((name) => ({ continent: name, tip: CONTINENTS[name][i % CONTINENTS[name].length], home: name === home }));
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const DEFAULT_TZ = 'Africa/Lagos'; // for people whose app hasn't told us their time zone yet
const zoneOf = (u) => u?.tz || DEFAULT_TZ;
const localDay = (tz = DEFAULT_TZ, t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: tz }); // 2026-12-18
const localHour = (tz = DEFAULT_TZ, t = Date.now()) => Number(new Date(t).toLocaleString('en-GB', { timeZone: tz, hour: '2-digit', hour12: false })) % 24;
const utcDay = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const dayIndex = (day) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

export const settings = () => ({ ...DEFAULTS, ...(db.get('meta', 'newsletter') || {}) });
export async function saveSettings(patch) {
  const cur = db.get('meta', 'newsletter') || { id: 'newsletter', history: [] };
  return db.put('meta', 'newsletter', { ...cur, ...patch });
}

async function secret() {
  let s = db.get('meta', 'newsletterSecret');
  if (!s) s = await db.put('meta', 'newsletterSecret', { id: 'newsletterSecret', value: crypto.randomBytes(32).toString('hex') });
  return s.value;
}
export async function unsubscribeToken(userId) {
  const sig = crypto.createHmac('sha256', await secret()).update(`unsub:${userId}`).digest('base64url').slice(0, 22);
  return `${userId}.${sig}`;
}
export async function userFromUnsubscribe(token) {
  const [userId] = String(token || '').split('.');
  if (!userId || token !== (await unsubscribeToken(userId))) return undefined;
  return db.get('users', userId);
}

const emailOf = (u) => u.email || u.google?.email;
export const eligibleUsers = () => db.all('users').filter((u) => !u.mergedInto && emailOf(u) && !u.newsletterOff);

/** Up to `count` users, least recently emailed first, random among equals. */
function pickRecipients(count) {
  return eligibleUsers()
    .map((u) => ({ u, last: u.newsletterAt || 0, r: Math.random() }))
    .sort((a, b) => a.last - b.last || a.r - b.r)
    .slice(0, count)
    .map((x) => x.u);
}

/** Today's email for one person. */
export async function morningEmail(user, day = localDay(zoneOf(user))) {
  const i = dayIndex(day);
  const world = worldTips(day, user?.tz);
  const prayer = PRAYERS[i % PRAYERS.length];
  const tip = TIPS[i % TIPS.length];
  const first = String(user?.name || '').trim().split(/\s+/)[0] || 'friend';
  const base = PUBLIC_BASE || 'https://www.safeng.ai';
  const unsub = `${base}/newsletter/unsubscribe/${user ? await unsubscribeToken(user.id) : 'preview'}`;
  const d = donateInfo();
  const subject = 'Good morning from SafeNg 🙏 Your prayer for today';
  const text = [
    `Good morning ${first},`,
    '',
    "Today's prayer:",
    prayer,
    '',
    "Today's reminder:",
    REMINDER,
    `Report a crime: ${base}/report`,
    `Check the live hotspot map before you head out (Silver and Gold): ${base}/hotspots`,
    '',
    'Safety tip of the day:',
    tip,
    '',
    'Safety around the world:',
    ...world.map((w) => `- ${w.continent}: ${w.tip}`),
    '',
    'Help SafeNg grow: SafeNg is free for everyone. If you can, support it with a donation of any amount:',
    `${d.bank} · ${d.accountNumber} · ${d.accountName}`,
    `From outside Nigeria: SWIFT ${d.swift}, account ${d.usdAccount || d.accountNumber}`,
    `Or open SafeNg → Settings → Support SafeNg: ${base}/donate`,
    '',
    'Stay safe, and look out for one another.',
    'The SafeNg team',
    '',
    `Don't want these morning emails? Unsubscribe: ${unsub}`,
  ].join('\n');
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:auto;padding:24px;color:#101828;line-height:1.5">
  ${PUBLIC_BASE ? `<img src="${PUBLIC_BASE}/brand/logo.png" width="160" height="40" alt="SafeNg" style="display:block;border:0;margin:0 0 20px">` : '<h2 style="margin:0 0 16px;color:#0E1A2B">SafeNg</h2>'}
  <p style="font-size:18px;margin:0 0 16px">Good morning ${esc(first)},</p>
  <div style="background:#F0FDF9;border-left:4px solid #3EE6B5;padding:14px 16px;border-radius:8px;margin:0 0 18px">
    <p style="margin:0 0 6px;font-weight:700;color:#0E1A2B">🙏 Today's prayer</p>
    <p style="margin:0;font-size:17px;font-style:italic">${esc(prayer)}</p>
  </div>
  <div style="background:#FFFAEB;border-left:4px solid #F79009;padding:14px 16px;border-radius:8px;margin:0 0 18px">
    <p style="margin:0 0 6px;font-weight:700;color:#0E1A2B">⚠️ Today's reminder</p>
    <p style="margin:0 0 8px">${esc(REMINDER)}</p>
    <a href="${esc(base)}/report" style="color:#0E1A2B;font-weight:700">Report a crime in SafeNg →</a><br>
    <a href="${esc(base)}/hotspots" style="color:#0E1A2B;font-weight:700">Check the live hotspot map before you head out →</a> <span style="color:#667085;font-size:13px">(Silver and Gold)</span>
  </div>
  <p style="margin:0 0 6px;font-weight:700;color:#0E1A2B">🛡️ Safety tip of the day</p>
  <p style="margin:0 0 18px">${esc(tip)}</p>
  <p style="margin:0 0 8px;font-weight:700;color:#0E1A2B">🌍 Safety around the world</p>
  <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 18px">${world
    .map((w) => `<tr><td style="padding:8px 0;border-top:1px solid #EAECF0;vertical-align:top"><b style="color:#0E1A2B">${esc(w.continent)}${w.home ? ' (you)' : ''}</b><br>${esc(w.tip)}</td></tr>`)
    .join('')}</table>
  <div style="background:#F9FAFB;border:1px solid #EAECF0;padding:14px 16px;border-radius:8px;margin:0 0 18px">
    <p style="margin:0 0 6px;font-weight:700;color:#0E1A2B">💚 Help SafeNg grow</p>
    <p style="margin:0 0 8px">SafeNg is free for everyone. If you can, support it with a donation of any amount:</p>
    <p style="margin:0"><b>${esc(d.bank)}</b><br>Account number: <b>${esc(d.accountNumber)}</b><br>Account name: <b>${esc(d.accountName)}</b></p>
    <p style="margin:8px 0 0;color:#475467;font-size:14px">From outside Nigeria: SWIFT <b>${esc(d.swift)}</b>${d.usdAccount ? `, USD account <b>${esc(d.usdAccount)}</b>` : ''}. Every gift helps SafeNg reach more people worldwide.</p>
  </div>
  <p style="margin:20px 0"><a href="${esc(base)}" style="display:inline-block;padding:12px 18px;border-radius:10px;background:#0E1A2B;color:#fff;text-decoration:none;font-weight:700">Open SafeNg</a></p>
  <p style="margin:0">Stay safe, and look out for one another.<br>The SafeNg team</p>
  <p style="color:#667085;font-size:12px;margin-top:24px">You're getting this because you have a SafeNg account. <a href="${esc(unsub)}" style="color:#667085">Unsubscribe</a> from morning emails.</p>
</div>`;
  return { subject, text, html, prayer, tip, world };
}

async function sendOne(u) {
  try {
    await sendEmail({ to: emailOf(u), ...(await morningEmail(u)) });
    await db.update('users', u.id, (x) => void (x.newsletterAt = Date.now()));
    return true;
  } catch (e) {
    console.error('[newsletter] send failed:', e.message);
    return false;
  }
}

async function logRun(day, by, delta) {
  const cur = settings();
  const history = [...(cur.history || [])];
  let run = by ? null : history.find((h) => h.day === day && !h.by);
  if (!run) {
    run = { day, at: Date.now(), sent: 0, failed: 0, eligible: eligibleUsers().length, by };
    history.unshift(run);
  }
  run.sent += delta.sent || 0;
  run.failed += delta.failed || 0;
  if (delta.picked != null) run.picked = delta.picked;
  await saveSettings({ history: history.slice(0, 60) });
  return run;
}

/** "Send now" from admin: a fresh pick of people gets today's email straight away, whatever their time. */
export async function runNewsletter({ by } = {}) {
  const s = settings();
  let sent = 0;
  let failed = 0;
  for (const u of pickRecipients(s.count)) (await sendOne(u)) ? sent++ : failed++;
  const day = utcDay();
  const cur = settings();
  const run = { day, at: Date.now(), sent, failed, eligible: eligibleUsers().length, by: by || 'Admin' };
  await saveSettings({ history: [run, ...(cur.history || [])].slice(0, 60) });
  console.log(`[newsletter] sent now by ${run.by}: ${sent} sent, ${failed} failed`);
  return run;
}

let ticking = false;
/** Daily: pick today's people worldwide once per UTC day, then email each at `hour` in their own time zone. */
export async function tick() {
  const s = settings();
  if (s.paused || ticking) return;
  ticking = true;
  try {
    const day = utcDay();
    if (s.batchDay !== day) {
      const picked = pickRecipients(s.count).map((u) => u.id);
      await saveSettings({ batchDay: day, batch: picked, batchSent: [], lastRunDay: day });
      await logRun(day, null, { picked: picked.length });
    }
    const cur = settings();
    const done = new Set(cur.batchSent || []);
    let sent = 0;
    let failed = 0;
    for (const id of cur.batch || []) {
      if (done.has(id)) continue;
      const u = db.get('users', id);
      if (!u || u.newsletterOff || !emailOf(u)) {
        done.add(id);
        continue;
      }
      if (localHour(zoneOf(u)) < cur.hour) continue; // not their morning yet
      (await sendOne(u)) ? sent++ : failed++;
      done.add(id);
    }
    if (sent || failed || done.size !== (cur.batchSent || []).length) {
      await saveSettings({ batchSent: [...done] });
      if (sent || failed) {
        await logRun(day, null, { sent, failed });
        console.log(`[newsletter] ${day}: sent ${sent}, failed ${failed}`);
      }
    }
  } finally {
    ticking = false;
  }
}

export function startNewsletterSchedule() {
  const run = () => tick().catch((e) => console.error('[newsletter]', e));
  setInterval(run, CHECK_EVERY).unref();
  setTimeout(run, 30_000).unref();
}
