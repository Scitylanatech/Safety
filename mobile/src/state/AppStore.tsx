import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { deleteMediaFolder } from '@/lib/media';
import type { Account, Contact, Incident, Profile, Report, Ride, Watch, WatchPhoto } from '@/lib/types';
import { uid } from '@/lib/util';

export const MIN_CONTACTS = 3;
export const MAX_CONTACTS = 5;

type State = {
  profile: Profile;
  contacts: Contact[];
  ride?: Ride;
  watch?: Watch;
  incident?: Incident;
  reports: Report[];
  account: Account;
};

const STORAGE_KEY = 'safeng:state:v1';
const initial: State = {
  profile: { name: '', codeWord: '', onboarded: false },
  contacts: [],
  reports: [],
  account: { installId: '' },
};
const newInstallId = () => uid() + uid() + uid();

/** Has an account: name, phone number and verified email. Required before anything else opens. */
export const isSignedUp = ({ profile, account }: Pick<State, 'profile' | 'account'>) =>
  !!(profile.name.trim() && profile.phone && account.email);

type Store = State & {
  loaded: boolean;
  setProfile: (p: Partial<Profile>) => void;
  setContacts: (c: Contact[]) => void;
  /** Replaces the previous ride. The ONLY way old ride photos are removed. */
  startRide: (ride: Ride) => Promise<void>;
  /** Patch the current ride; pass rideId to ignore the patch if the ride has since been replaced. */
  updateRide: (patch: Partial<Ride>, rideId?: string) => void;
  setWatch: (w: Watch | undefined) => void;
  /** Patch the current watch; pass watchId to ignore the patch if the watch has since been replaced. */
  updateWatch: (patch: Partial<Watch>, watchId?: string) => void;
  /** Change the watch's photo list from its latest value (safe while uploads are running). */
  updateWatchPhotos: (fn: (photos: WatchPhoto[]) => WatchPhoto[], watchId: string) => void;
  setIncident: (i: Incident | undefined) => void;
  updateIncident: (patch: Partial<Incident>) => void;
  saveReport: (r: Report) => void;
  setAccount: (a: Partial<Account>) => void;
};

const Ctx = createContext<Store | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(initial);
  const [loaded, setLoaded] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        const saved = raw ? (JSON.parse(raw) as Partial<State>) : {};
        const account = { ...initial.account, ...saved.account };
        if (!account.installId) account.installId = newInstallId();
        setState({ ...initial, ...saved, account });
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state, loaded]);

  const patch = useCallback((fn: (s: State) => Partial<State>) => setState((s) => ({ ...s, ...fn(s) })), []);

  const startRide = useCallback(
    async (ride: Ride) => {
      const previous = stateRef.current.ride;
      patch(() => ({ ride }));
      if (previous && previous.id !== ride.id) await deleteMediaFolder(`rides/${previous.id}`).catch(() => {});
    },
    [patch],
  );

  const store = useMemo<Store>(
    () => ({
      ...state,
      loaded,
      setProfile: (p) => patch((s) => ({ profile: { ...s.profile, ...p } })),
      setContacts: (contacts) => patch(() => ({ contacts })),
      startRide,
      updateRide: (p, rideId) =>
        patch((s) => (s.ride && (!rideId || s.ride.id === rideId) ? { ride: { ...s.ride, ...p } } : {})),
      setWatch: (watch) => patch(() => ({ watch })),
      updateWatch: (p, watchId) =>
        patch((s) => (s.watch && (!watchId || s.watch.id === watchId) ? { watch: { ...s.watch, ...p } } : {})),
      updateWatchPhotos: (fn, watchId) =>
        patch((s) => (s.watch && s.watch.id === watchId ? { watch: { ...s.watch, photos: fn(s.watch.photos ?? []) } } : {})),
      setIncident: (incident) => patch(() => ({ incident })),
      updateIncident: (p) => patch((s) => (s.incident ? { incident: { ...s.incident, ...p } } : {})),
      saveReport: (r) => patch((s) => ({ reports: [r, ...s.reports.filter((x) => x.id !== r.id)] })),
      setAccount: (a) => patch((s) => ({ account: { ...s.account, ...a } })),
    }),
    [state, loaded, patch, startRide],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useApp() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useApp must be used inside AppStoreProvider');
  return s;
}
