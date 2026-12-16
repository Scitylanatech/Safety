// Android/iOS: native Google sign-in needs @react-native-google-signin/google-signin plus
// per-platform OAuth clients (see README). Until then, nothing is shown; email codes work everywhere.

export const googleSignInAvailable = false;

export function GoogleSignInButton(_props: { onCredential: (credential: string) => void }) {
  return null;
}

export function googleSignOutLocal() {}
