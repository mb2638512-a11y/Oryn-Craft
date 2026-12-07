import { Platform } from 'react-native';
import { getSupabase } from './client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  // @ts-expect-error Firebase 12 RN runtime export is missing from shared typings.
  getReactNativePersistence,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  initializeAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  updatePassword as firebaseUpdatePassword,
  type Auth,
  type User,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBPq_LdJXOulSTe6GftTnGM44URVBwzbOs',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'adnantahirorg.firebaseapp.com',
  projectId: 'adnantahirorg',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '1:1098279396877:web:63281e6a146b0647125744',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '1098279396877',
};

let firebaseAuthInstance: Auth | null = null;

export async function ensureFirebaseSupabaseRole(user: User) {
  const tokenResult = await user.getIdTokenResult();
  const roleIsReady = tokenResult.claims.role === 'authenticated';
  const emailClaimIsFresh = tokenResult.claims.email_verified === user.emailVerified;
  if (roleIsReady && emailClaimIsFresh) return;
  if (!roleIsReady) {
    const idToken = await user.getIdToken();
    const { data, error } = await getSupabase().functions.invoke('firebase-set-role', { body: { idToken, uid: user.uid } });
    if (error) throw new Error('Firebase login succeeded, but Supabase access could not be enabled. Configure the Firebase Admin service-account secret for the firebase-set-role Edge Function. ' + error.message);
    if (!data?.success) throw new Error(data?.error || 'Firebase role assignment failed.');
  }
  // Refresh after email verification changes so the verified email claim is
  // present before the legacy profile UUID is resolved.
  await user.getIdToken(true);
}

export function getFirebaseAuth(): Auth {
  if (!firebaseConfig.apiKey || !firebaseConfig.appId || !firebaseConfig.authDomain) {
    throw new Error('Firebase is not configured. Add the Firebase Web app config to the EXPO_PUBLIC_FIREBASE_* environment variables.');
  }
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  if (firebaseAuthInstance) return firebaseAuthInstance;
  if (Platform.OS === 'web') {
    firebaseAuthInstance = getAuth(app);
  } else {
    try {
      firebaseAuthInstance = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
    } catch {
      // Auth may already be initialized during Fast Refresh.
      firebaseAuthInstance = getAuth(app);
    }
  }
  return firebaseAuthInstance;
}

export function subscribeToFirebaseAuth(listener: (user: User | null) => void) {
  try {
    return onAuthStateChanged(getFirebaseAuth(), listener);
  } catch {
    // Keep the app usable before Firebase public client config is supplied.
    listener(null);
    return () => undefined;
  }
}

/** Web Google sign-in is Firebase-only; Supabase Google Auth is not involved. */
export async function signInWithGooglePopup() {
  if (Platform.OS !== 'web') throw new Error('Google popup sign-in is available on Web only.');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(getFirebaseAuth(), provider);
  await ensureFirebaseSupabaseRole(result.user);
  return result.user;
}

/** Android Google ID tokens are verified only by Firebase Auth. */
export async function signInWithGoogleIdToken(idToken: string) {
  if (!idToken) throw new Error('Google did not return an ID token.');
  const result = await signInWithCredential(getFirebaseAuth(), GoogleAuthProvider.credential(idToken));
  await ensureFirebaseSupabaseRole(result.user);
  return result.user;
}

export async function signInWithFirebasePassword(email: string, password: string) {
  const result = await signInWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
  await ensureFirebaseSupabaseRole(result.user);
  if (!result.user.emailVerified) throw new Error('Please verify your email address using the link we sent before signing in.');
  return result.user;
}

export async function signUpWithFirebasePassword(email: string, password: string, displayName = '') {
  const result = await createUserWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
  if (displayName.trim()) await updateProfile(result.user, { displayName: displayName.trim() });
  await sendEmailVerification(result.user);
  await ensureFirebaseSupabaseRole(result.user);
  return result.user;
}

export async function sendFirebasePasswordReset(email: string) {
  await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
}

export async function signOutFromBothAuthProviders() {
  if (firebaseConfig.apiKey && firebaseConfig.appId && firebaseConfig.authDomain) await firebaseSignOut(getFirebaseAuth());
}

export async function updateFirebasePassword(password: string) {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error('No Firebase user is signed in.');
  await firebaseUpdatePassword(user, password);
}
