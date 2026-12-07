import { getFirebaseAuth, ensureFirebaseSupabaseRole } from './firebaseAuth';
import { getSupabase } from './client';
export type CurrentAppIdentity = { id: string; firebaseUid: string; email: string | null; displayName: string | null; photoURL: string | null; accessToken: string };
export async function getCurrentAppIdentity(): Promise<CurrentAppIdentity | null> {
  const user = getFirebaseAuth().currentUser;
  if (!user) return null;
  await user.reload().catch(() => undefined);
  const refreshedUser = getFirebaseAuth().currentUser || user;
  // Background role provisioning: grants the Supabase 'authenticated'
  // claim when the firebase-set-role Edge Function is configured.
  // Never blocks identity resolution or sign-in.
  void ensureFirebaseSupabaseRole(refreshedUser);
  const accessToken = await refreshedUser.getIdToken().catch(() => '');
  try {
    const { data, error } = await getSupabase().rpc('get_or_create_app_user_id');
    if (!error && data) {
      return { id: String(data), firebaseUid: refreshedUser.uid, email: refreshedUser.email, displayName: refreshedUser.displayName, photoURL: refreshedUser.photoURL, accessToken };
    }
    console.warn('[auth] Supabase profile RPC unavailable yet, using Firebase uid identity:', error?.message);
  } catch (error) {
    console.warn('[auth] Supabase profile RPC unavailable yet, using Firebase uid identity:', error instanceof Error ? error.message : error);
  }
  // Signed-in Firebase identity is enough to use the workspace. Once the
  // role secret is deployed, the RPC above resolves the profile id and
  // cloud sync activates automatically.
  return { id: refreshedUser.uid, firebaseUid: refreshedUser.uid, email: refreshedUser.email, displayName: refreshedUser.displayName, photoURL: refreshedUser.photoURL, accessToken };
}
export async function getCurrentAppUserId(): Promise<string | null> {
  const identity = await getCurrentAppIdentity();
  return identity?.id ?? null;
}
