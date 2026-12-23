/**
 * Web build: browsers can't share location in the background, so none of this runs. Live location on
 * the web stays exactly as it was (shared while SafeNg is open; see LiveLocation). Mirrors the native
 * module's exports so callers don't need platform checks.
 */
export type BgTarget = { kind: 'sos' | 'ride' | 'watch'; id: string };
export type BgTexts = { title: string; body: string; allow: string; notNow: string };
export type BgNotice = { title: string; body: string };

export const hasBackgroundLocation = async () => false;
export const askBackgroundLocation = async (_texts: BgTexts) => false;
export const askedBackgroundLocation = async () => true;
export const startBackgroundLocation = async (_t: BgTarget, _n: BgNotice) => false;
export const stopBackgroundLocation = async () => {};
export const backgroundLocationSupported = false;
