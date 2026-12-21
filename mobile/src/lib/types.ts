export type Contact = { id: string; name: string; phone: string; email?: string; relation?: string };

export type GeoPoint = { lat: number; lng: number; accuracy?: number; address?: string; at: number };

export type Station = { name: string; phone?: string; lat: number; lng: number; distanceKm: number };

export type RidePhotoKind = 'exterior' | 'plate' | 'driver' | 'interior';

export type RidePhoto = {
  kind: RidePhotoKind;
  label: string;
  /** Persistent local uri (native file:// or web idb://). */
  uri: string;
  takenAt: number;
  location?: GeoPoint;
};

export type Ride = {
  id: string;
  createdAt: number;
  endedAt?: number;
  photos: RidePhoto[];
  plate?: string;
  notes?: string;
  startLocation?: GeoPoint;
  /** Listen for the spoken code word while this ride is active. */
  listening: boolean;
  serverId?: string;
  shareUrl?: string;
  uploadError?: string;
};

export type Gender = 'female' | 'male' | 'unspecified';

export type Lang = 'en' | 'pcm' | 'fr' | 'sw' | 'zu' | 'af' | 'sn';

export type Profile = {
  name: string;
  /** Secret code phrase, 1 to 3 words. */
  codeWord: string;
  /** How many times the phrase must be said to raise an SOS by voice (1 to 3). Unset means once. */
  codeRepeat?: number;
  /** Joined SafeNg's shared security force: get alerts when someone within 5 km raises an SOS. */
  helpNearby?: boolean;
  onboarded: boolean;
  /** Saw (or skipped) the app tour that opens on the home screen the first time. */
  tourDone?: boolean;
  /** The person's own phone number, international form (+234...). Required to use the app. */
  phone?: string;
  gender?: Gender;
  /** App language; unset means English. */
  lang?: Lang;
  /** ISO 3166 country code, e.g. NG. Sets the phone code and emergency numbers. */
  country?: string;
  /** Best score (out of 5) and number of plays for each Brain break quiz. */
  quizBest?: Partial<Record<'words' | 'maths' | 'history', { best: number; at: number; plays: number }>>;
};

/** What the person says is happening, picked after the SOS has gone out. */
export type EmergencyType = 'one_chance' | 'kidnapping' | 'sexual_assault' | 'domestic_violence' | 'robbery' | 'other';

export type WatchSituation = 'walking' | 'meeting' | 'home' | 'night_out' | 'travel' | 'other';

/** What a safety watch photo shows: a building, the person they're meeting, a car, or anything else that identifies. */
export type WatchPhotoKind = 'place' | 'person' | 'vehicle' | 'other';
export type WatchPhoto = {
  id: string;
  kind: WatchPhotoKind;
  caption?: string;
  /** Persistent local uri (native file:// or web idb://). */
  uri: string;
  takenAt: number;
  location?: GeoPoint;
  /** Saved on the server (only then can contacts see it in an alert). */
  uploaded?: boolean;
};

/** Safety watch: code word listening and a check-in timer for situations that aren't a ride. */
export type Watch = {
  id: string;
  createdAt: number;
  endedAt?: number;
  endedBy?: 'user' | 'sos';
  situation: WatchSituation;
  note?: string;
  listening: boolean;
  /** When the person must next check in. Contacts are texted 5 minutes after this. */
  deadline?: number;
  /** Photos of the place, person, vehicle or ID, shown to contacts if an alert goes out. */
  photos?: WatchPhoto[];
  /** Chosen check-in interval in minutes (0 = no timer); reused for the next check-in. */
  intervalMin: number;
  lastCheckInAt?: number;
  serverId?: string;
  /** Set when the server couldn't be reached, so the timer isn't protecting them. */
  syncError?: string;
};

export type Incident = {
  id: string;
  startedAt: number;
  trigger: 'button' | 'voice';
  context?: 'ride' | 'watch' | 'anytime';
  type?: EmergencyType;
  /** The type the server has been told about. */
  typeSynced?: EmergencyType;
  serverId?: string;
  url?: string;
  /** True when the server could not be reached and we fell back to the phone's SMS app. */
  offline?: boolean;
  location?: GeoPoint;
  stations: Station[];
  contactsAlerted: number;
  /** SafeNg helpers within 5 km who were alerted (Gold members' SOS only). */
  nearbyAlerted?: number;
  chunksSent: number;
  resolvedAt?: number;
};

export type Report = {
  id: string;
  category: string;
  description: string;
  occurredAt: number;
  createdAt: number;
  location?: GeoPoint;
  photos: string[];
  audio?: string;
  anonymous: boolean;
  status: 'sent' | 'pending';
  serverId?: string;
};

export type GoogleProfile = { email: string; name?: string; picture?: string };

export type Account = {
  /** Random id for this install, generated once. Lets the server count users without a login. */
  installId: string;
  userId?: string;
  token?: string;
  /** Verified email (by code or Google). Set means signed in. */
  email?: string;
  google?: GoogleProfile;
  backupAt?: number;
  /** The plan, as the server last reported it. */
  plan?: PlanInfo;
  /** Plan prices as the server last reported them (admins can change them). */
  prices?: import('./api').Prices;
  /** Morning prayer email on (signed-in users; the server's value). */
  newsletter?: boolean;
};

export type PlanKey = 'free' | 'silver' | 'gold';
export type PlanInfo = {
  plan: PlanKey;
  /** When the paid plan ends (ms). */
  until: number | null;
  /** Covered by a family member's Gold plan. */
  family: boolean;
  /** Quoted in the bank transfer so admins can match the payment. */
  payCode: string | null;
};

export type Backup = { name: string; gender?: Gender; phone?: string; contacts: { name: string; phone: string; relation?: string }[]; at: number };
