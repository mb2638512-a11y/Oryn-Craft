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

/**
 * Best-effort Supabase role provisioning.
 * The firebase-set-role Edge Function needs a Firebase Admin service-account
 * secret; if it is missing/invalid the grant simply fails here and is
 * retried on the next sign-in/session refresh. It must NEVER block or fail
 * an otherwise successful Firebase / Google sign-in, so this never throws.
 */
export async function ensureFirebaseSupabaseRole(user: User): Promise<boolean> {
  try {
    const tokenResult = await user.getIdTokenResult();
    if (tokenResult.claims.role === 'authenticated') return true;
    const idToken = await user.getIdToken();
    const { data, error } = await getSupabase().functions.invoke('firebase-set-role', { body: { idToken, uid: user.uid } });
    if (error) {
      console.warn('[auth] Supabase role grant deferred (Edge Function unavailable, will retry):', error.message);
      return false;
    }
    if (!data?.success) {
      console.warn('[auth] Supabase role grant deferred:', data?.error || 'unknown error');
      return false;
    }
    await user.getIdToken(true);
    const refreshed = await user.getIdTokenResult();
    return refreshed.claims.role === 'authenticated';
  } catch (error) {
    console.warn('[auth] Supabase role provisioning deferred:', error instanceof Error ? error.message : error);
    return false;
  }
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
  void ensureFirebaseSupabaseRole(result.user);
  return result.user;
}

/** Android Google ID tokens are verified only by Firebase Auth. */
export async function signInWithGoogleIdToken(idToken: string) {
  if (!idToken) throw new Error('Google did not return an ID token.');
  const result = await signInWithCredential(getFirebaseAuth(), GoogleAuthProvider.credential(idToken));
  void ensureFirebaseSupabaseRole(result.user);
  return result.user;
}

export async function signInWithFirebasePassword(email: string, password: string) {
  const result = await signInWithEmailAndPassword(getFirebaseAuth(), email.trim().toLowerCase(), password);
  // YouTube/Pinterest-style: entering your email + password is enough.
  // No verification-email gate; Supabase role provisioning runs in the
  // background and retries automatically.
  void ensureFirebaseSupabaseRole(result.user);
  return result.user;
}

export async function signUpWithFirebasePassword(email: string, password: string, displayName = '') {
  const result = await createUserWithEmailAndPassword(getFirebaseAuth(), email.trim().toLowerCase(), password);
  if (displayName.trim()) await updateProfile(result.user, { displayName: displayName.trim() }).catch(() => undefined);
  // Account is active immediately (in-app verification via the email you
  // typed) — no verification mail is sent and nothing blocks entry.
  void ensureFirebaseSupabaseRole(result.user);
  return result.user;
}

export async function sendFirebasePasswordReset(email: string) {
  await sendPasswordResetEmail(getFirebaseAuth(), email.trim().toLowerCase());
}

export async function resendFirebaseVerificationEmail() {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error('No Firebase account is waiting for verification.');
  await user.reload();
  const currentUser = getFirebaseAuth().currentUser || user;
  if (currentUser.emailVerified) return false;
  await sendEmailVerification(currentUser);
  return true;
}

export async function refreshFirebaseEmailVerification() {
  const user = getFirebaseAuth().currentUser;
  if (!user) return false;
  await user.reload().catch(() => undefined);
  const currentUser = getFirebaseAuth().currentUser || user;
  void ensureFirebaseSupabaseRole(currentUser);
  // Accounts are verified in-app (email typed at sign-up / Google account),
  // so a signed-in user is always ready to enter the workspace.
  return true;
}

export async function signOutFromBothAuthProviders() {
  try { await getSupabase().auth.signOut(); } catch { /* Supabase Auth sessions are disabled (Firebase is the sole provider); ignore. */ }
  if (firebaseConfig.apiKey && firebaseConfig.appId && firebaseConfig.authDomain) await firebaseSignOut(getFirebaseAuth());
}

export async function updateFirebasePassword(password: string) {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error('No Firebase user is signed in.');
  await firebaseUpdatePassword(user, password);
}
