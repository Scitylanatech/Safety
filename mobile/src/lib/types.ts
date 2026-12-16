export type Contact = { id: string; name: string; phone: string; relation?: string };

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

export type Profile = { name: string; codeWord: string; onboarded: boolean };

export type Incident = {
  id: string;
  startedAt: number;
  trigger: 'button' | 'voice';
  serverId?: string;
  url?: string;
  /** True when the server could not be reached and we fell back to the phone's SMS app. */
  offline?: boolean;
  location?: GeoPoint;
  stations: Station[];
  contactsAlerted: number;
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
};

export type Backup = { name: string; contacts: { name: string; phone: string; relation?: string }[]; at: number };
