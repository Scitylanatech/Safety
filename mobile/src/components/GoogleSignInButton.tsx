// Android/iOS: native Google sign-in needs @react-native-google-signin/google-signin plus
// per-platform OAuth clients (see README). Until that is set up, point people to the web version.
import { P } from './ui';

export const googleSignInAvailable = false;

export function GoogleSignInButton(_props: { onCredential: (credential: string) => void }) {
  return <P muted>Google sign-in is available on the SafeNg website for now. It's coming to the app soon.</P>;
}

export function googleSignOutLocal() {}
