import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { useApp } from '@/state/AppStore';
import { accountFrom, registerUser } from './api';
import type { PlanKey } from './types';

/** Check-in timers shorter than this need Silver or Gold. */
export const FREE_MIN_CHECKIN = 30;
export const PRICES: Record<Exclude<PlanKey, 'free'>, number> = { silver: 2000, gold: 5000 };
export const PLAN_ORDER: PlanKey[] = ['free', 'silver', 'gold'];
export const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`;

/** The plan in force now (an expired paid plan counts as Free), and what it allows. */
export function usePlan() {
  const { account } = useApp();
  const info = account.plan;
  const paid = !!info && info.plan !== 'free' && (!info.until || info.until > Date.now());
  const plan: PlanKey = paid ? info!.plan : 'free';
  return {
    plan,
    paid,
    until: paid ? info?.until ?? null : null,
    family: paid && !!info?.family,
    payCode: info?.payCode ?? null,
    maxContacts: plan === 'free' ? 3 : 5,
    shortCheckins: paid,
  };
}

/** Ask the server for the latest plan (e.g. right after paying). */
export function useRefreshPlan() {
  const app = useApp();
  return async () => {
    const { account, profile, contacts } = app;
    const r = await registerUser({
      installId: account.installId,
      name: profile.name,
      gender: profile.gender,
      platform: Platform.OS,
      contactsCount: contacts.length,
      appVersion: Constants.expoConfig?.version,
    });
    app.setAccount(accountFrom(r));
    return r.user.plan;
  };
}
