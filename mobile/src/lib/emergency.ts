import type { EmergencyType, Gender, WatchSituation } from './types';

export const EMERGENCY_TYPES: { key: EmergencyType; label: string; hint: string }[] = [
  { key: 'one_chance', label: 'One-chance / ride', hint: 'Keep the phone out of sight. Your car photos are on your contacts’ page.' },
  { key: 'kidnapping', label: 'Kidnapping', hint: 'Hide the phone if you can and black out the screen. Recording and location updates continue.' },
  { key: 'sexual_assault', label: 'Rape / sexual assault', hint: 'Get to a safe place if you can. Your contacts can see where you are. You can call 112.' },
  { key: 'domestic_violence', label: 'Domestic violence', hint: 'If the person is nearby, black out the screen. It looks off but keeps recording.' },
  { key: 'robbery', label: 'Robbery / attack', hint: 'Your safety comes first. Give up belongings if you have to.' },
  { key: 'other', label: 'Something else', hint: 'Your contacts are alerted and can hear the recordings.' },
];
export const emergencyLabel = (t?: EmergencyType) => EMERGENCY_TYPES.find((e) => e.key === t)?.label;

export const WATCH_SITUATIONS: { key: WatchSituation; label: string }[] = [
  { key: 'walking', label: 'Walking or out alone' },
  { key: 'meeting', label: 'Meeting someone new' },
  { key: 'home', label: 'At home' },
  { key: 'night_out', label: 'Out at night' },
  { key: 'travel', label: 'Travelling' },
  { key: 'other', label: 'Other' },
];
export const situationLabel = (s: WatchSituation) => WATCH_SITUATIONS.find((w) => w.key === s)?.label ?? 'Other';

export const GENDERS: { key: Gender; label: string }[] = [
  { key: 'female', label: 'Female' },
  { key: 'male', label: 'Male' },
  { key: 'unspecified', label: 'Prefer not to say' },
];

/** Check-in timer choices, in minutes (0 = no timer). */
export const CHECKIN_OPTIONS = [0, 30, 60, 120, 240];
export const checkinLabel = (m: number) => (m === 0 ? 'No timer' : m < 60 ? `${m} min` : `${m / 60} h`);
