import type { T } from '@/i18n';
import type { Key } from '@/i18n/en';
import type { EmergencyType, Gender, WatchSituation } from './types';

// Keys only: labels and hints come from the translations (type.*, hint.*, situation.*, gender.*).
export const EMERGENCY_TYPES: EmergencyType[] = ['one_chance', 'kidnapping', 'sexual_assault', 'domestic_violence', 'robbery', 'other'];
export const emergencyLabel = (t: T, type: EmergencyType) => t(`type.${type}` as Key);
export const emergencyHint = (t: T, type: EmergencyType, number: string) => t(`hint.${type}` as Key, { number });

export const WATCH_SITUATIONS: WatchSituation[] = ['walking', 'meeting', 'home', 'night_out', 'travel', 'other'];
export const situationLabel = (t: T, s: WatchSituation) => t(`situation.${s}` as Key);

export const GENDERS: Gender[] = ['female', 'male', 'unspecified'];
export const genderLabel = (t: T, g: Gender) => t(`gender.${g}` as Key);

/** Check-in timer choices, in minutes (0 = no timer). */
export const CHECKIN_OPTIONS = [0, 5, 10, 30, 60, 120, 240];
export const checkinLabel = (t: T, m: number) => (m === 0 ? t('watch.noTimer') : m < 60 ? t('watch.minutes', { n: m }) : t('watch.hours', { n: m / 60 }));
