// Emergency types, safety-watch situations and genders, shared by the API, contact pages and admin.

/** What the person says is happening. Chosen in the app after the SOS has gone out. */
export const EMERGENCY_TYPES = {
  one_chance: 'One-chance / ride',
  kidnapping: 'Kidnapping',
  sexual_assault: 'Rape / sexual assault',
  domestic_violence: 'Domestic violence',
  robbery: 'Robbery / attack',
  other: 'Other emergency',
  // Set by the server only, when a safety watch's check-in time passes.
  missed_checkin: 'Missed safety check-in',
};
const USER_TYPES = new Set(Object.keys(EMERGENCY_TYPES).filter((k) => k !== 'missed_checkin'));
export const cleanType = (t) => (typeof t === 'string' && USER_TYPES.has(t) ? t : undefined);

/** Where the SOS came from. */
export const CONTEXTS = { ride: 'During a ride', watch: 'During a safety watch', anytime: 'Anytime SOS' };

export const WATCH_SITUATIONS = {
  walking: 'Walking or out alone',
  meeting: 'Meeting someone new',
  home: 'At home',
  night_out: 'Out at night',
  travel: 'Travelling',
  other: 'Other',
};
export const cleanSituation = (s) => (typeof s === 'string' && s in WATCH_SITUATIONS ? s : 'other');

export const GENDERS = { female: 'Female', male: 'Male', unspecified: 'Prefer not to say' };
export const cleanGender = (g) => (typeof g === 'string' && g in GENDERS ? g : undefined);
