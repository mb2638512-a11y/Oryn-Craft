import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  // Firebase 12 exposes this symbol in the React Native runtime entrypoint;
  // its shared TypeScript declarations currently omit the RN-only export.
  // @ts-expect-error Firebase RN runtime export is missing from shared typings.
  getReactNativePersistence,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  initializeAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type Auth,
} from 'firebase/auth';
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


export async function signInWithFirebasePassword(email: string, password: string) {
  const firebaseResult = await signInWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
  try {
    const { data, error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    if (!data.session) throw new Error('Supabase did not create a session. Check whether email confirmation is required.');
    return { firebaseUser: firebaseResult.user, supabaseSession: data.session };
  } catch (error) {
    await firebaseSignOut(getFirebaseAuth()).catch(() => undefined);
    throw new Error(
      error instanceof Error
        ? `Firebase sign-in succeeded, but the matching Supabase account could not sign in: ${error.message}. Use the same email and password in both providers, or sign up with the Firebase option first.`
        : 'Firebase sign-in succeeded, but Supabase sign-in failed.',
    );
  }
}

export async function signUpWithFirebasePassword(email: string, password: string, emailRedirectTo?: string) {
  const firebaseResult = await createUserWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
  await sendEmailVerification(firebaseResult.user);
  try {
    const { data, error } = await getSupabase().auth.signUp({
      email: email.trim(),
      password,
      options: emailRedirectTo ? { emailRedirectTo } : undefined,
    });
    if (error) {
      // A matching Supabase account may already exist. Verify the supplied
      // password before treating it as the backend identity for this Firebase user.
      const existing = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
      if (existing.error || !existing.data.session) throw error;
      return { firebaseUser: firebaseResult.user, supabaseSession: existing.data.session, needsEmailConfirmation: false };
    }
    return {
      firebaseUser: firebaseResult.user,
      supabaseSession: data.session,
      needsEmailConfirmation: !data.session,
    };
  } catch (error) {
    // Keep Firebase account so the user can retry the Supabase half after
    // resolving a pre-existing account or confirmation requirement.
    throw new Error(
      error instanceof Error
        ? `Firebase account created, but Supabase account setup needs attention: ${error.message}`
        : 'Firebase account created, but Supabase account setup needs attention.',
    );
  }
}

export async function sendFirebasePasswordReset(email: string) {
  await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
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
