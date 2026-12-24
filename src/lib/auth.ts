import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { app, usingEmulator } from './firebase';

// Separate from firebase.ts so customers do not download the sign-in code.
export const auth = getAuth(app);

if (usingEmulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  auth.settings.appVerificationDisabledForTesting = true;
}
