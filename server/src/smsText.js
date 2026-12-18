// Text messages to SOS contacts, in the user's app language.
// The app sends `lang`, `tz` (its time zone) and `emergency` (the local number) with SOS, watch and ride requests.
// Keep the wording in step with the app's own fallback texts (mobile/src/i18n, keys sms.*).

const DICTS = {
  en: {
    selfNote: 'This is a copy of the alert sent to your SOS contacts.',
    selfSubject: 'Copy: {subject}',
    testSms: "TEST SOS from {name}: This is just a test for SafeNg, ensuring safety of lives and property. Click here to join and let's secure each other: {url}\nNote: this is a TEST SOS message only.",
    subjTest: 'TEST SOS from {name} (only a test)',
    joinButton: 'Join SafeNg',
    subjSos: 'SOS: {name} needs help',
    subjSafe: '{name} is safe',
    subjRide: '{name} is entering a vehicle',
    subjWatch: '{name} started a safety watch',
    subjMissed: 'Alert: {name} missed a safety check-in',
    subjCheckedIn: '{name} checked in and is safe',
    emailButton: 'Open live updates',
    emailFooter: "You're getting this because {name} added you as an emergency contact in the SafeNg safety app.",
    sos: 'SOS! {name} needs help.',
    sosRide: 'SOS! {name} needs help during a ride.',
    watchOn: 'On a safety watch ({situation}).',
    location: 'Location: {link}',
    police: 'Nearest police:',
    live: 'Live video, audio & updates: {url}',
    emergency: 'Emergency: {number}',
    safe: '{name} has marked themselves SAFE. Thank you for looking out for them. {url}',
    ride: '{name} is entering a vehicle.',
    ridePlate: '{name} is entering a vehicle (plate {plate}).',
    from: 'From: {link}',
    carPhotos: 'Car & driver photos: {url}',
    watchStart: '{name} started a SafeNg safety watch ({situation}).',
    watchDeadline: "If they don't check in by {time}, SafeNg will text you again.",
    checkedIn: '{name} has now checked in on SafeNg and says they are safe. {url}',
    missed: 'SafeNg alert: {name} did not check in by {time}.',
    missedStarted: 'They started a safety watch at {time} ({situation}).',
    lastLoc: 'Last known location ({time}): {link}',
    reachNow: 'Please try to reach them now.',
    details: 'Details: {url}',
    'sit.walking': 'Walking or out alone',
    'sit.meeting': 'Meeting someone new',
    'sit.home': 'At home',
    'sit.night_out': 'Out at night',
    'sit.travel': 'Travelling',
    'sit.other': 'Safety watch',
  },
  fr: {
    selfNote: "Ceci est une copie de l'alerte envoyée à vos contacts SOS.",
    selfSubject: 'Copie : {subject}',
    testSms: "SOS TEST de {name} : ceci n'est qu'un test de SafeNg, pour la sécurité des personnes et des biens. Cliquez ici pour nous rejoindre et protégeons-nous les uns les autres : {url}\nRemarque : ceci est uniquement un message SOS de TEST.",
    subjTest: 'SOS TEST de {name} (simple test)',
    joinButton: 'Rejoindre SafeNg',
    subjSos: "SOS : {name} a besoin d'aide",
    subjSafe: '{name} est en sécurité',
    subjRide: '{name} monte dans un véhicule',
    subjWatch: '{name} a lancé une veille sécurité',
    subjMissed: "Alerte : {name} n'a pas confirmé être en sécurité",
    subjCheckedIn: '{name} a confirmé être en sécurité',
    emailButton: 'Voir les nouvelles en direct',
    emailFooter: "Vous recevez ce message car {name} vous a ajouté(e) comme contact d'urgence dans l'application de sécurité SafeNg.",
    sos: "SOS ! {name} a besoin d'aide.",
    sosRide: "SOS ! {name} a besoin d'aide pendant un trajet.",
    watchOn: 'En veille sécurité ({situation}).',
    location: 'Position : {link}',
    police: 'Police la plus proche :',
    live: 'Vidéo, audio en direct et nouvelles : {url}',
    emergency: 'Urgences : {number}',
    safe: '{name} indique être EN SÉCURITÉ. Merci de veiller sur cette personne. {url}',
    ride: '{name} monte dans un véhicule.',
    ridePlate: '{name} monte dans un véhicule (plaque {plate}).',
    from: 'Départ : {link}',
    carPhotos: 'Photos de la voiture et du chauffeur : {url}',
    watchStart: '{name} a lancé une veille sécurité SafeNg ({situation}).',
    watchDeadline: 'Sans confirmation avant {time}, SafeNg vous enverra un nouveau message.',
    checkedIn: '{name} vient de confirmer sur SafeNg être en sécurité. {url}',
    missed: "Alerte SafeNg : {name} n'a pas confirmé avant {time}.",
    missedStarted: 'Veille sécurité lancée à {time} ({situation}).',
    lastLoc: 'Dernière position connue ({time}) : {link}',
    reachNow: 'Essayez de joindre cette personne maintenant.',
    details: 'Détails : {url}',
    'sit.walking': 'À pied ou seul(e) dehors',
    'sit.meeting': 'Rencontre avec une personne inconnue',
    'sit.home': 'À la maison',
    'sit.night_out': 'Sortie de nuit',
    'sit.travel': 'En voyage',
    'sit.other': 'Veille sécurité',
  },
  sw: {
    selfNote: 'Hii ni nakala ya arifa iliyotumwa kwa watu wako wa SOS.',
    selfSubject: 'Nakala: {subject}',
    testSms: 'SOS YA MAJARIBIO kutoka kwa {name}: Huu ni majaribio tu ya SafeNg, kwa usalama wa maisha na mali. Bofya hapa kujiunga na tulindane: {url}\nKumbuka: huu ni ujumbe wa MAJARIBIO wa SOS tu.',
    subjTest: 'SOS ya majaribio kutoka kwa {name} (majaribio tu)',
    joinButton: 'Jiunge na SafeNg',
    subjSos: 'SOS: {name} anahitaji msaada',
    subjSafe: '{name} yuko salama',
    subjRide: '{name} anaingia kwenye gari',
    subjWatch: '{name} ameanzisha ulinzi wa usalama',
    subjMissed: 'Tahadhari: {name} hakuthibitisha usalama wake',
    subjCheckedIn: '{name} amethibitisha kuwa yuko salama',
    emailButton: 'Fungua taarifa za moja kwa moja',
    emailFooter: 'Umepokea ujumbe huu kwa sababu {name} amekuweka kama mtu wa kuwasiliana naye wakati wa dharura kwenye programu ya usalama ya SafeNg.',
    sos: 'SOS! {name} anahitaji msaada.',
    sosRide: 'SOS! {name} anahitaji msaada akiwa safarini kwenye gari.',
    watchOn: 'Yuko kwenye ulinzi wa usalama ({situation}).',
    location: 'Mahali: {link}',
    police: 'Polisi walio karibu:',
    live: 'Video, sauti ya moja kwa moja na taarifa: {url}',
    emergency: 'Dharura: {number}',
    safe: '{name} amethibitisha kuwa yuko SALAMA. Asante kwa kumjali. {url}',
    ride: '{name} anaingia kwenye gari.',
    ridePlate: '{name} anaingia kwenye gari (namba {plate}).',
    from: 'Kutoka: {link}',
    carPhotos: 'Picha za gari na dereva: {url}',
    watchStart: '{name} ameanzisha ulinzi wa usalama wa SafeNg ({situation}).',
    watchDeadline: 'Asipothibitisha kuwa yuko salama kufikia {time}, SafeNg itakutumia ujumbe tena.',
    checkedIn: '{name} sasa amethibitisha kwenye SafeNg kuwa yuko salama. {url}',
    missed: 'Tahadhari ya SafeNg: {name} hajathibitisha kuwa yuko salama kufikia {time}.',
    missedStarted: 'Alianzisha ulinzi wa usalama saa {time} ({situation}).',
    lastLoc: 'Mahali alipokuwa mwisho ({time}): {link}',
    reachNow: 'Tafadhali jaribu kuwasiliana naye sasa.',
    details: 'Maelezo: {url}',
    'sit.walking': 'Anatembea au yuko peke yake nje',
    'sit.meeting': 'Anakutana na mtu mpya',
    'sit.home': 'Yuko nyumbani',
    'sit.night_out': 'Yuko nje usiku',
    'sit.travel': 'Yuko safarini',
    'sit.other': 'Ulinzi wa usalama',
  },
  zu: {
    selfNote: 'Lena ikhophi yesexwayiso esithunyelwe kubantu bakho be-SOS.',
    selfSubject: 'Ikhophi: {subject}',
    testSms: 'UKUHLOLWA KWE-SOS ku-{name}: Lokhu wukuhlola nje kwe-SafeNg, ukuvikela izimpilo nempahla. Chofoza lapha ukuze ujoyine futhi sivikelane: {url}\nQaphela: lona ngumyalezo we-SOS wokuHLOLA kuphela.',
    subjTest: 'Ukuhlolwa kwe-SOS ku-{name} (wukuhlola nje)',
    joinButton: 'Joyina i-SafeNg',
    subjSos: 'SOS: U-{name} udinga usizo',
    subjSafe: 'U-{name} uphephile',
    subjRide: 'U-{name} ungena emotweni',
    subjWatch: 'U-{name} uqale ukuqapha ukuphepha',
    subjMissed: 'Isexwayiso: U-{name} akaziqinisekisanga',
    subjCheckedIn: 'U-{name} uziqinisekisile futhi uphephile',
    emailButton: 'Vula izibuyekezo ezibukhoma',
    emailFooter: 'Uthola lo myalezo ngoba u-{name} ukufake njengomuntu okumele athintwe uma kunesimo esiphuthumayo kuhlelo lokuphepha lwe-SafeNg.',
    sos: 'SOS! U-{name} udinga usizo.',
    sosRide: 'SOS! U-{name} udinga usizo esohambweni ngemoto.',
    watchOn: 'Ukuqapha ukuphepha kuvuliwe ({situation}).',
    location: 'Indawo: {link}',
    police: 'Amaphoyisa aseduze:',
    live: 'Ividiyo, umsindo obukhoma nezibuyekezo: {url}',
    emergency: 'Usizo oluphuthumayo: {number}',
    safe: 'U-{name} uthi UPHEPHILE. Siyabonga ngokumbheka. {url}',
    ride: 'U-{name} ungena emotweni.',
    ridePlate: 'U-{name} ungena emotweni (inombolo {plate}).',
    from: 'Usuka: {link}',
    carPhotos: 'Izithombe zemoto nomshayeli: {url}',
    watchStart: 'U-{name} uqale ukuqapha ukuphepha kwe-SafeNg ({situation}).',
    watchDeadline: 'Uma engaziqinisekisi ngo-{time}, i-SafeNg izokuthumelela umyalezo futhi.',
    checkedIn: 'U-{name} usekuqinisekisile ku-SafeNg ukuthi uphephile. {url}',
    missed: 'Isexwayiso se-SafeNg: U-{name} akaziqinisekisanga ngo-{time}.',
    missedStarted: 'Uqale ukuqapha ukuphepha ngo-{time} ({situation}).',
    lastLoc: 'Indawo yokugcina eyaziwayo ({time}): {link}',
    reachNow: 'Sicela uzame ukumthinta manje.',
    details: 'Imininingwane: {url}',
    'sit.walking': 'Uhamba noma ungedwa ngaphandle',
    'sit.meeting': 'Uhlangana nomuntu omusha',
    'sit.home': 'Usekhaya',
    'sit.night_out': 'Uphumile ebusuku',
    'sit.travel': 'Usohambweni',
    'sit.other': 'Ukuqapha ukuphepha',
  },
  af: {
    selfNote: "Dit is 'n afskrif van die waarskuwing wat aan jou SOS-kontakte gestuur is.",
    selfSubject: 'Afskrif: {subject}',
    testSms: "TOETS-SOS van {name}: Dit is net 'n toets vir SafeNg, vir die veiligheid van lewens en eiendom. Klik hier om aan te sluit en kom ons beskerm mekaar: {url}\nLet wel: dit is slegs 'n TOETS-SOS-boodskap.",
    subjTest: "Toets-SOS van {name} (net 'n toets)",
    joinButton: 'Sluit aan by SafeNg',
    subjSos: 'SOS: {name} het hulp nodig',
    subjSafe: '{name} is veilig',
    subjRide: "{name} klim in 'n voertuig",
    subjWatch: "{name} het 'n veiligheidswag begin",
    subjMissed: "Waarskuwing: {name} het 'n veiligheidsinmelding gemis",
    subjCheckedIn: '{name} het ingemeld en is veilig',
    emailButton: 'Maak regstreekse nuus oop',
    emailFooter: 'Jy kry hierdie e-pos omdat {name} jou as noodkontak in die SafeNg-veiligheidstoep bygevoeg het.',
    sos: 'SOS! {name} het hulp nodig.',
    sosRide: "SOS! {name} het hulp nodig tydens 'n rit.",
    watchOn: 'Op veiligheidswag ({situation}).',
    location: 'Ligging: {link}',
    police: 'Naaste polisie:',
    live: 'Regstreekse video, klank en nuus: {url}',
    emergency: 'Nood: {number}',
    safe: '{name} het aangedui dat hulle VEILIG is. Dankie dat jy na hulle omsien. {url}',
    ride: "{name} klim in 'n voertuig.",
    ridePlate: "{name} klim in 'n voertuig (registrasie {plate}).",
    from: 'Vanaf: {link}',
    carPhotos: "Foto's van motor en bestuurder: {url}",
    watchStart: "{name} het 'n SafeNg-veiligheidswag begin ({situation}).",
    watchDeadline: "As hulle nie teen {time} inmeld nie, stuur SafeNg weer vir jou 'n boodskap.",
    checkedIn: '{name} het nou op SafeNg ingemeld en sê hulle is veilig. {url}',
    missed: 'SafeNg-waarskuwing: {name} het nie teen {time} ingemeld nie.',
    missedStarted: "Hulle het om {time} 'n veiligheidswag begin ({situation}).",
    lastLoc: 'Laaste bekende ligging ({time}): {link}',
    reachNow: 'Probeer hulle asseblief nou bereik.',
    details: 'Besonderhede: {url}',
    'sit.walking': 'Stap of alleen buite',
    'sit.meeting': 'Ontmoet iemand nuuts',
    'sit.home': 'By die huis',
    'sit.night_out': 'Saans uit',
    'sit.travel': 'Op reis',
    'sit.other': 'Veiligheidswag',
  },
  sn: {
    selfNote: 'Iyi kopi yeyambiro yakatumirwa kuvanhu vako veSOS.',
    selfSubject: 'Kopi: {subject}',
    testSms: 'SOS YEKUEDZA kubva kuna {name}: Uku kuedza chete kweSafeNg, kuchengetedza hupenyu nezvinhu. Dzvanya pano kuti ujoine uye tichengetedzane: {url}\nCherechedza: iyi imeseji yeSOS yeKUEDZA chete.',
    subjTest: 'SOS yekuedza kubva kuna {name} (kuedza chete)',
    joinButton: 'Joina SafeNg',
    subjSos: 'SOS: {name} anoda rubatsiro',
    subjSafe: '{name} akachengeteka',
    subjRide: '{name} ari kupinda mumotokari',
    subjWatch: '{name} atanga kuchengetedza',
    subjMissed: 'Yambiro: {name} haana kuzivisa kuti akachengeteka',
    subjCheckedIn: '{name} azivisa kuti akachengeteka',
    emailButton: 'Vhura nhau dziri kuitika',
    emailFooter: 'Uri kugamuchira meseji iyi nekuti {name} akakuisa semunhu anofanira kubatwa panguva yenjodzi muapp yekuchengetedza yeSafeNg.',
    sos: 'SOS! {name} anoda rubatsiro.',
    sosRide: 'SOS! {name} anoda rubatsiro ari parwendo mumotokari.',
    watchOn: 'Ari pakuchengetedza ({situation}).',
    location: 'Nzvimbo: {link}',
    police: 'Mapurisa ari pedyo:',
    live: 'Vhidhiyo, inzwi riri kuitika uye nhau: {url}',
    emergency: 'Rubatsiro rwekukurumidza: {number}',
    safe: '{name} ataura kuti AKACHENGETEKA. Tinokutendai nekumuchengeta. {url}',
    ride: '{name} ari kupinda mumotokari.',
    ridePlate: '{name} ari kupinda mumotokari (nhamba {plate}).',
    from: 'Kubva: {link}',
    carPhotos: 'Mifananidzo yemotokari nemutyairi: {url}',
    watchStart: '{name} atanga kuchengetedza kweSafeNg ({situation}).',
    watchDeadline: 'Kana asingazivise kuti akachengeteka kusvika {time}, SafeNg ichakutumirai meseji zvakare.',
    checkedIn: '{name} azivisa paSafeNg kuti akachengeteka. {url}',
    missed: 'Yambiro yeSafeNg: {name} haana kuzivisa kuti akachengeteka kusvika {time}.',
    missedStarted: 'Akatanga kuchengetedza nenguva {time} ({situation}).',
    lastLoc: 'Nzvimbo yekupedzisira inozivikanwa ({time}): {link}',
    reachNow: 'Ndapota edzai kumubata izvozvi.',
    details: 'Ruzivo rwakawanda: {url}',
    'sit.walking': 'Ari kufamba kana ari ega panze',
    'sit.meeting': 'Ari kusangana nemunhu mutsva',
    'sit.home': 'Ari kumba',
    'sit.night_out': 'Ari panze usiku',
    'sit.travel': 'Ari parwendo',
    'sit.other': 'Kuchengetedza',
  },
};

const TIME_LOCALES = { en: 'en-NG', fr: 'fr-FR', sw: 'sw-KE', zu: 'zu-ZA', af: 'af-ZA', sn: 'en-ZW' };
const DEFAULT_TZ = 'Africa/Lagos';
const DEFAULT_EMERGENCY = '112';

export const cleanLang = (l) => (typeof l === 'string' && l in DICTS ? l : undefined);

export function cleanTz(tz) {
  if (typeof tz !== 'string' || tz.length > 60) return undefined;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return undefined;
  }
}

/** The local emergency number the app sent (digits only, 2–6 long). */
export function cleanEmergency(e) {
  const n = typeof e?.general === 'string' ? e.general.trim() : '';
  return /^[0-9]{2,6}$/.test(n) ? n : undefined;
}

/**
 * A translator for one message. `opts` is anything stored with the alert: { lang, tz, emergency }.
 * Returns { t, time, situation, emergency }.
 */
export function smsFor(opts = {}) {
  const lang = cleanLang(opts.lang) || 'en';
  const dict = DICTS[lang];
  const tz = cleanTz(opts.tz) || DEFAULT_TZ;
  const t = (key, vars = {}) => {
    let s = dict[key] ?? DICTS.en[key] ?? key;
    for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
  const time = (ms) => {
    try {
      return new Date(ms).toLocaleTimeString(TIME_LOCALES[lang], { timeZone: tz, hour: '2-digit', minute: '2-digit' });
    } catch {
      return new Date(ms).toLocaleTimeString('en-NG', { timeZone: DEFAULT_TZ, hour: '2-digit', minute: '2-digit' });
    }
  };
  /** "Walking or out alone: note" for a watch. */
  const situation = (w) => `${t(`sit.${w.situation}`) || t('sit.other')}${w.note ? `: ${w.note}` : ''}`;
  return { t, time, situation, emergency: opts.emergency || DEFAULT_EMERGENCY, lang };
}

export const SMS_LANGS = Object.keys(DICTS);
export const _dicts = DICTS; // for tests
