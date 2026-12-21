// Countries with their international dialling codes, and emergency numbers where we know them.

export type Country = { iso: string; name: string; dial: string };

// [ISO 3166-1 alpha-2, English name, dialling code without "+"]
const RAW: [string, string, string][] = [
  ['AF', 'Afghanistan', '93'], ['AL', 'Albania', '355'], ['DZ', 'Algeria', '213'], ['AS', 'American Samoa', '1684'],
  ['AD', 'Andorra', '376'], ['AO', 'Angola', '244'], ['AI', 'Anguilla', '1264'], ['AG', 'Antigua and Barbuda', '1268'],
  ['AR', 'Argentina', '54'], ['AM', 'Armenia', '374'], ['AW', 'Aruba', '297'], ['AU', 'Australia', '61'],
  ['AT', 'Austria', '43'], ['AZ', 'Azerbaijan', '994'], ['BS', 'Bahamas', '1242'], ['BH', 'Bahrain', '973'],
  ['BD', 'Bangladesh', '880'], ['BB', 'Barbados', '1246'], ['BY', 'Belarus', '375'], ['BE', 'Belgium', '32'],
  ['BZ', 'Belize', '501'], ['BJ', 'Benin', '229'], ['BM', 'Bermuda', '1441'], ['BT', 'Bhutan', '975'],
  ['BO', 'Bolivia', '591'], ['BA', 'Bosnia and Herzegovina', '387'], ['BW', 'Botswana', '267'], ['BR', 'Brazil', '55'],
  ['VG', 'British Virgin Islands', '1284'], ['BN', 'Brunei', '673'], ['BG', 'Bulgaria', '359'], ['BF', 'Burkina Faso', '226'],
  ['BI', 'Burundi', '257'], ['KH', 'Cambodia', '855'], ['CM', 'Cameroon', '237'], ['CA', 'Canada', '1'],
  ['CV', 'Cape Verde', '238'], ['KY', 'Cayman Islands', '1345'], ['CF', 'Central African Republic', '236'], ['TD', 'Chad', '235'],
  ['CL', 'Chile', '56'], ['CN', 'China', '86'], ['CO', 'Colombia', '57'], ['KM', 'Comoros', '269'],
  ['CG', 'Congo', '242'], ['CD', 'Congo (DRC)', '243'], ['CK', 'Cook Islands', '682'], ['CR', 'Costa Rica', '506'],
  ['CI', "Côte d'Ivoire", '225'], ['HR', 'Croatia', '385'], ['CU', 'Cuba', '53'], ['CW', 'Curaçao', '599'],
  ['CY', 'Cyprus', '357'], ['CZ', 'Czechia', '420'], ['DK', 'Denmark', '45'], ['DJ', 'Djibouti', '253'],
  ['DM', 'Dominica', '1767'], ['DO', 'Dominican Republic', '1809'], ['EC', 'Ecuador', '593'], ['EG', 'Egypt', '20'],
  ['SV', 'El Salvador', '503'], ['GQ', 'Equatorial Guinea', '240'], ['ER', 'Eritrea', '291'], ['EE', 'Estonia', '372'],
  ['SZ', 'Eswatini', '268'], ['ET', 'Ethiopia', '251'], ['FK', 'Falkland Islands', '500'], ['FO', 'Faroe Islands', '298'],
  ['FJ', 'Fiji', '679'], ['FI', 'Finland', '358'], ['FR', 'France', '33'], ['GF', 'French Guiana', '594'],
  ['PF', 'French Polynesia', '689'], ['GA', 'Gabon', '241'], ['GM', 'Gambia', '220'], ['GE', 'Georgia', '995'],
  ['DE', 'Germany', '49'], ['GH', 'Ghana', '233'], ['GI', 'Gibraltar', '350'], ['GR', 'Greece', '30'],
  ['GL', 'Greenland', '299'], ['GD', 'Grenada', '1473'], ['GP', 'Guadeloupe', '590'], ['GU', 'Guam', '1671'],
  ['GT', 'Guatemala', '502'], ['GG', 'Guernsey', '44'], ['GN', 'Guinea', '224'], ['GW', 'Guinea-Bissau', '245'],
  ['GY', 'Guyana', '592'], ['HT', 'Haiti', '509'], ['HN', 'Honduras', '504'], ['HK', 'Hong Kong', '852'],
  ['HU', 'Hungary', '36'], ['IS', 'Iceland', '354'], ['IN', 'India', '91'], ['ID', 'Indonesia', '62'],
  ['IR', 'Iran', '98'], ['IQ', 'Iraq', '964'], ['IE', 'Ireland', '353'], ['IM', 'Isle of Man', '44'],
  ['IL', 'Israel', '972'], ['IT', 'Italy', '39'], ['JM', 'Jamaica', '1876'], ['JP', 'Japan', '81'],
  ['JE', 'Jersey', '44'], ['JO', 'Jordan', '962'], ['KZ', 'Kazakhstan', '7'], ['KE', 'Kenya', '254'],
  ['KI', 'Kiribati', '686'], ['XK', 'Kosovo', '383'], ['KW', 'Kuwait', '965'], ['KG', 'Kyrgyzstan', '996'],
  ['LA', 'Laos', '856'], ['LV', 'Latvia', '371'], ['LB', 'Lebanon', '961'], ['LS', 'Lesotho', '266'],
  ['LR', 'Liberia', '231'], ['LY', 'Libya', '218'], ['LI', 'Liechtenstein', '423'], ['LT', 'Lithuania', '370'],
  ['LU', 'Luxembourg', '352'], ['MO', 'Macau', '853'], ['MG', 'Madagascar', '261'], ['MW', 'Malawi', '265'],
  ['MY', 'Malaysia', '60'], ['MV', 'Maldives', '960'], ['ML', 'Mali', '223'], ['MT', 'Malta', '356'],
  ['MH', 'Marshall Islands', '692'], ['MQ', 'Martinique', '596'], ['MR', 'Mauritania', '222'], ['MU', 'Mauritius', '230'],
  ['YT', 'Mayotte', '262'], ['MX', 'Mexico', '52'], ['FM', 'Micronesia', '691'], ['MD', 'Moldova', '373'],
  ['MC', 'Monaco', '377'], ['MN', 'Mongolia', '976'], ['ME', 'Montenegro', '382'], ['MS', 'Montserrat', '1664'],
  ['MA', 'Morocco', '212'], ['MZ', 'Mozambique', '258'], ['MM', 'Myanmar', '95'], ['NA', 'Namibia', '264'],
  ['NR', 'Nauru', '674'], ['NP', 'Nepal', '977'], ['NL', 'Netherlands', '31'], ['NC', 'New Caledonia', '687'],
  ['NZ', 'New Zealand', '64'], ['NI', 'Nicaragua', '505'], ['NE', 'Niger', '227'], ['NG', 'Nigeria', '234'],
  ['NU', 'Niue', '683'], ['KP', 'North Korea', '850'], ['MK', 'North Macedonia', '389'], ['MP', 'Northern Mariana Islands', '1670'],
  ['NO', 'Norway', '47'], ['OM', 'Oman', '968'], ['PK', 'Pakistan', '92'], ['PW', 'Palau', '680'],
  ['PS', 'Palestine', '970'], ['PA', 'Panama', '507'], ['PG', 'Papua New Guinea', '675'], ['PY', 'Paraguay', '595'],
  ['PE', 'Peru', '51'], ['PH', 'Philippines', '63'], ['PL', 'Poland', '48'], ['PT', 'Portugal', '351'],
  ['PR', 'Puerto Rico', '1787'], ['QA', 'Qatar', '974'], ['RE', 'Réunion', '262'], ['RO', 'Romania', '40'],
  ['RU', 'Russia', '7'], ['RW', 'Rwanda', '250'], ['KN', 'Saint Kitts and Nevis', '1869'], ['LC', 'Saint Lucia', '1758'],
  ['VC', 'Saint Vincent and the Grenadines', '1784'], ['WS', 'Samoa', '685'], ['SM', 'San Marino', '378'], ['ST', 'São Tomé and Príncipe', '239'],
  ['SA', 'Saudi Arabia', '966'], ['SN', 'Senegal', '221'], ['RS', 'Serbia', '381'], ['SC', 'Seychelles', '248'],
  ['SL', 'Sierra Leone', '232'], ['SG', 'Singapore', '65'], ['SX', 'Sint Maarten', '1721'], ['SK', 'Slovakia', '421'],
  ['SI', 'Slovenia', '386'], ['SB', 'Solomon Islands', '677'], ['SO', 'Somalia', '252'], ['ZA', 'South Africa', '27'],
  ['KR', 'South Korea', '82'], ['SS', 'South Sudan', '211'], ['ES', 'Spain', '34'], ['LK', 'Sri Lanka', '94'],
  ['SD', 'Sudan', '249'], ['SR', 'Suriname', '597'], ['SE', 'Sweden', '46'], ['CH', 'Switzerland', '41'],
  ['SY', 'Syria', '963'], ['TW', 'Taiwan', '886'], ['TJ', 'Tajikistan', '992'], ['TZ', 'Tanzania', '255'],
  ['TH', 'Thailand', '66'], ['TL', 'Timor-Leste', '670'], ['TG', 'Togo', '228'], ['TO', 'Tonga', '676'],
  ['TT', 'Trinidad and Tobago', '1868'], ['TN', 'Tunisia', '216'], ['TR', 'Türkiye', '90'], ['TM', 'Turkmenistan', '993'],
  ['TC', 'Turks and Caicos Islands', '1649'], ['TV', 'Tuvalu', '688'], ['UG', 'Uganda', '256'], ['UA', 'Ukraine', '380'],
  ['AE', 'United Arab Emirates', '971'], ['GB', 'United Kingdom', '44'], ['US', 'United States', '1'], ['UY', 'Uruguay', '598'],
  ['VI', 'US Virgin Islands', '1340'], ['UZ', 'Uzbekistan', '998'], ['VU', 'Vanuatu', '678'], ['VA', 'Vatican City', '39'],
  ['VE', 'Venezuela', '58'], ['VN', 'Vietnam', '84'], ['WF', 'Wallis and Futuna', '681'], ['EH', 'Western Sahara', '212'],
  ['YE', 'Yemen', '967'], ['ZM', 'Zambia', '260'], ['ZW', 'Zimbabwe', '263'],
];

export const COUNTRIES: Country[] = RAW.map(([iso, name, dial]) => ({ iso, name, dial }));
export const DEFAULT_COUNTRY = 'NG';

// Where several countries share a dialling code, the one most people with it live in.
const MAIN_FOR_DIAL: Record<string, string> = { '1': 'US', '44': 'GB', '39': 'IT', '7': 'RU', '262': 'RE', '212': 'MA' };

/** The country a +number most likely belongs to (longest matching dialling code). */
export function countryOfPhone(phone: string): string | undefined {
  const digits = phone.replace(/^\+/, '');
  let best: Country | undefined;
  for (const c of COUNTRIES) if (digits.startsWith(c.dial) && (!best || c.dial.length > best.dial.length)) best = c;
  return best && (MAIN_FOR_DIAL[best.dial] ?? best.iso);
}
export const countryByIso = (iso?: string) => COUNTRIES.find((c) => c.iso === iso) ?? COUNTRIES.find((c) => c.iso === DEFAULT_COUNTRY)!;

/** Country name in the given locale when the phone supports it, else English. */
export function countryName(c: Country, locale?: string) {
  try {
    const Names = (Intl as unknown as { DisplayNames?: new (l: string[], o: { type: string }) => { of: (code: string) => string | undefined } }).DisplayNames;
    if (Names && locale) return new Names([locale], { type: 'region' }).of(c.iso) || c.name;
  } catch {
    // no localized names on this phone
  }
  return c.name;
}

/** 🇳🇬 from "NG". */
export const flag = (iso: string) => String.fromCodePoint(...[...iso.toUpperCase()].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));

export type Emergency = { general: string; police?: string; ambulance?: string; verified: boolean };

// General emergency number, plus police/ambulance where they differ. Only countries we are sure of;
// everywhere else falls back to 112, which most mobile networks route to emergency services.
// Please double-check before relying on a country, as numbers change.
const EMERGENCY: Record<string, Omit<Emergency, 'verified'>> = {
  NG: { general: '112', police: '199' },
  ZA: { general: '112', police: '10111', ambulance: '10177' },
  KE: { general: '999' },
  TZ: { general: '112' },
  UG: { general: '999' },
  ZW: { general: '999', police: '995', ambulance: '994' },
  GH: { general: '112', police: '191', ambulance: '193' },
  RW: { general: '112' },
  ZM: { general: '999' },
  BW: { general: '999', ambulance: '997' },
  NA: { general: '112', police: '10111' },
  ET: { general: '991', ambulance: '907' },
  EG: { general: '122', ambulance: '123' },
  MA: { general: '19', ambulance: '15' },
  TN: { general: '197', ambulance: '190' },
  DZ: { general: '17', ambulance: '14' },
  SN: { general: '17', ambulance: '15' },
  CM: { general: '117' },
  US: { general: '911' },
  CA: { general: '911' },
  MX: { general: '911' },
  PR: { general: '911' },
  GB: { general: '999' },
  IE: { general: '112' },
  AU: { general: '000' },
  NZ: { general: '111' },
  IN: { general: '112', police: '100' },
  CN: { general: '110', ambulance: '120' },
  JP: { general: '110', ambulance: '119' },
  KR: { general: '112', ambulance: '119' },
  AE: { general: '999', ambulance: '998' },
  SA: { general: '911' },
  BR: { general: '190', ambulance: '192' },
  AR: { general: '911' },
  IL: { general: '100', ambulance: '101' },
  PK: { general: '15', ambulance: '1122' },
  PH: { general: '911' },
  SG: { general: '999', ambulance: '995' },
  MY: { general: '999' },
  TH: { general: '191', ambulance: '1669' },
  ID: { general: '112' },
  TR: { general: '112' },
  RU: { general: '112' },
  CH: { general: '112', police: '117' },
  NO: { general: '112' },
  IS: { general: '112' },
  FR: { general: '112', police: '17' },
  DE: { general: '112', police: '110' },
  BE: { general: '112', police: '101' },
  IT: { general: '112' },
  ES: { general: '112' },
  PT: { general: '112' },
  NL: { general: '112' },
};
// The rest of the EU uses 112.
for (const iso of ['AT', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'GR', 'HU', 'LV', 'LT', 'LU', 'MT', 'PL', 'RO', 'SK', 'SI', 'SE']) {
  EMERGENCY[iso] = { general: '112' };
}

export function emergencyFor(iso?: string): Emergency {
  const e = EMERGENCY[iso ?? DEFAULT_COUNTRY];
  return e ? { ...e, verified: true } : { general: '112', verified: false };
}

/**
 * A phone number in international form (+234803…), or null.
 * Accepts +international, 00international, a local number with its trunk 0, or digits without the 0.
 */
export function normalizePhone(input: string, iso: string = DEFAULT_COUNTRY): string | null {
  let p = input.replace(/[\s().-]/g, '');
  const dial = countryByIso(iso).dial;
  if (p.startsWith('00')) p = '+' + p.slice(2);
  if (p.startsWith('+')) return /^\+\d{8,15}$/.test(p) ? p : null;
  if (!/^\d+$/.test(p)) return null;
  // Already includes the country code (e.g. 2348031234567).
  if (p.startsWith(dial) && p.length - dial.length >= 7 && p.length <= 15) return '+' + p;
  // Italian numbers keep their leading 0 after the country code.
  if (p.startsWith('0') && iso !== 'IT') p = p.slice(1);
  const full = dial + p;
  return full.length >= 8 && full.length <= 15 ? '+' + full : null;
}
