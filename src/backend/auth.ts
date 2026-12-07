import { getFirebaseAuth, signInWithFirebasePassword, signUpWithFirebasePassword, ensureFirebaseSupabaseRole } from './firebaseAuth';
import { getSupabase } from './client';
export async function ensureOwnProfile() {
  const user = getFirebaseAuth().currentUser;
  if (!user) return null;
  await user.reload();
  const refreshedUser = getFirebaseAuth().currentUser || user;
  if (refreshedUser.providerData.some(provider => provider.providerId === 'password') && !refreshedUser.emailVerified) return null;
  await ensureFirebaseSupabaseRole(refreshedUser);
  const { data, error } = await getSupabase().rpc('get_or_create_app_user_id');
  if (error) throw error;
  return String(data);
}
export async function signUpWithEmail(email: string, password: string, displayName = '') {
  const user = await signUpWithFirebasePassword(email.trim().toLowerCase(), password, displayName);
  if (!user.emailVerified) return { user, session: null };
  const profileId = await ensureOwnProfile();
  return { user, session: profileId ? { user: { id: profileId, email: user.email } } : null };
}
export async function signInWithEmail(email: string, password: string) {
  const user = await signInWithFirebasePassword(email.trim().toLowerCase(), password);
  let profileId = user.uid;
  try {
    profileId = await ensureOwnProfile() ?? user.uid;
  } catch {
    // Firebase identity is verified; profile provisioning can lag behind
    // (e.g. firebase-set-role Edge Function not deployed yet). Fall back
    // to the Firebase uid instead of failing the whole sign-in.
    profileId = user.uid;
  }
  return { user, session: { user: { id: profileId, email: user.email } } };
}
export async function signOut() { if (getFirebaseAuth().currentUser) await getFirebaseAuth().signOut(); }
export async function getCurrentSession() {
  const user = getFirebaseAuth().currentUser;
  if (!user) return null;
  try {
    const profileId = await ensureOwnProfile();
    if (!profileId) return null;
    const refreshedUser = getFirebaseAuth().currentUser || user;
    return { user: { id: profileId, email: refreshedUser.email, user_metadata: { display_name: refreshedUser.displayName, avatar_url: refreshedUser.photoURL } } };
  } catch {
    // Verified Firebase identity, but Supabase profile/role provisioning
    // failed. Enter the workspace with the Firebase identity instead of
    // locking the user on the auth page forever; data calls will surface
    // any remaining backend setup issue, and the next session refresh
    // retries provisioning automatically once the backend is ready.
    const currentUser = getFirebaseAuth().currentUser || user;
    if (currentUser.providerData.some(provider => provider.providerId === 'password') && !currentUser.emailVerified) return null;
    if (!currentUser.emailVerified) return null;
    return { user: { id: currentUser.uid, email: currentUser.email, user_metadata: { display_name: currentUser.displayName, avatar_url: currentUser.photoURL } } };
  }
}
