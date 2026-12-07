import { getFirebaseAuth, signInWithFirebasePassword, signUpWithFirebasePassword, ensureFirebaseSupabaseRole } from './firebaseAuth';
import { getSupabase } from './client';

function sessionFor(user: NonNullable<ReturnType<typeof getFirebaseAuth>['currentUser']>, profileId?: string | null) {
  return {
    user: {
      id: profileId ?? user.uid,
      email: user.email,
      user_metadata: { display_name: user.displayName, avatar_url: user.photoURL },
    },
  };
}

export async function ensureOwnProfile() {
  const user = getFirebaseAuth().currentUser;
  if (!user) return null;
  await user.reload().catch(() => undefined);
  const refreshedUser = getFirebaseAuth().currentUser || user;
  // Background: grant the Supabase role when possible; never blocks entry.
  void ensureFirebaseSupabaseRole(refreshedUser);
  const { data, error } = await getSupabase().rpc('get_or_create_app_user_id');
  if (error) throw error;
  return String(data);
}

export async function signUpWithEmail(email: string, password: string, displayName = '') {
  const user = await signUpWithFirebasePassword(email.trim().toLowerCase(), password, displayName);
  // Instant account (YouTube/Pinterest style): no verification mail, no
  // waiting room — the session is ready immediately.
  let profileId: string | null = user.uid;
  try {
    profileId = await ensureOwnProfile() ?? user.uid;
  } catch {
    profileId = user.uid;
  }
  return { user, session: sessionFor(user, profileId) };
}

export async function signInWithEmail(email: string, password: string) {
  const user = await signInWithFirebasePassword(email.trim().toLowerCase(), password);
  let profileId = user.uid;
  try {
    profileId = await ensureOwnProfile() ?? user.uid;
  } catch {
    profileId = user.uid;
  }
  return { user, session: sessionFor(user, profileId) };
}

export async function signOut() { if (getFirebaseAuth().currentUser) await getFirebaseAuth().signOut(); }

export async function getCurrentSession() {
  const user = getFirebaseAuth().currentUser;
  if (!user) return null;
  try {
    const profileId = await ensureOwnProfile();
    const currentUser = getFirebaseAuth().currentUser || user;
    return sessionFor(currentUser, profileId ?? currentUser.uid);
  } catch {
    // Firebase identity is signed in; Supabase profile provisioning may
    // lag (role Edge Function secret not deployed yet). Enter the
    // workspace with the Firebase identity — provisioning retries on
    // the next session refresh and self-heals once the backend is ready.
    const currentUser = getFirebaseAuth().currentUser || user;
    return sessionFor(currentUser, currentUser.uid);
  }
}
