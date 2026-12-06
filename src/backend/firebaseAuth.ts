import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  initializeAuth,
  signInWithCredential,
  signOut as firebaseSignOut,
  type Auth,
} from 'firebase/auth';
import { getReactNativePersistence } from 'firebase/auth';
import { getSupabase } from './client';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: 'adnantahirorg',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
};

let firebaseAuthInstance: Auth | null = null;

export function getFirebaseAuth(): Auth {
  if (!firebaseConfig.apiKey || !firebaseConfig.appId) {
    throw new Error('Firebase Google Sign-In is not configured yet. Add the Firebase Web app config to the EXPO_PUBLIC_FIREBASE_* environment variables.');
  }

  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  if (firebaseAuthInstance) return firebaseAuthInstance;

  if (Platform.OS === 'web') {
    firebaseAuthInstance = getAuth(app);
  } else {
    try {
      firebaseAuthInstance = initializeAuth(app, {
        persistence: getReactNativePersistence(AsyncStorage),
      });
    } catch {
      // Auth may already be initialized during Fast Refresh.
      firebaseAuthInstance = getAuth(app);
    }
  }
  return firebaseAuthInstance;
}

/**
 * The same Google ID token is verified independently by Firebase Auth and
 * Supabase Auth. This keeps Supabase RLS/database access working while Firebase
 * also maintains its own authenticated user/session.
 */
export async function signInWithGoogleIdToken(idToken: string, accessToken?: string | null) {
  if (!idToken) throw new Error('Google did not return an ID token.');

  const auth = getFirebaseAuth();
  const credential = GoogleAuthProvider.credential(idToken);
  const firebaseResult = await signInWithCredential(auth, credential);

  try {
    const { data, error } = await getSupabase().auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
      ...(accessToken ? { access_token: accessToken } : {}),
    });
    if (error) throw error;
    if (!data.session) throw new Error('Supabase did not create an authenticated session.');
    return { firebaseUser: firebaseResult.user, supabaseSession: data.session };
  } catch (error) {
    await firebaseSignOut(auth).catch(() => undefined);
    throw new Error(
      error instanceof Error
        ? `Google was verified by Firebase, but Supabase sign-in failed: ${error.message}. Make sure Google is enabled in Supabase Auth with the same Google OAuth credentials.`
        : 'Google was verified by Firebase, but Supabase sign-in failed. Check the Supabase Google provider configuration.',
    );
  }
}

export async function signOutFromBothAuthProviders() {
  const supabase = getSupabase();
  const firebaseTask = Promise.resolve().then(() => {
    if (!firebaseConfig.apiKey || !firebaseConfig.appId) return;
    return firebaseSignOut(getFirebaseAuth());
  });
  const results = await Promise.allSettled([supabase.auth.signOut(), firebaseTask]);
  const failed = results.find(result => result.status === 'rejected');
  if (failed && failed.status === 'rejected') throw failed.reason;
}
