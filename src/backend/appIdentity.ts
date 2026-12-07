import { getFirebaseAuth, ensureFirebaseSupabaseRole } from './firebaseAuth';
import { getSupabase } from './client';
export type CurrentAppIdentity = { id: string; firebaseUid: string; email: string | null; displayName: string | null; photoURL: string | null; accessToken: string };
export async function getCurrentAppIdentity(): Promise<CurrentAppIdentity | null> {
  const user = getFirebaseAuth().currentUser;
  if (!user) return null;
  await ensureFirebaseSupabaseRole(user);
  const accessToken = await user.getIdToken();
  const { data, error } = await getSupabase().rpc('get_or_create_app_user_id');
  if (error) throw new Error('Firebase login is active, but Supabase Firebase Third-Party Auth or the Firebase role claim is not configured. ' + error.message);
  if (!data) throw new Error('Could not resolve the creator profile for this Firebase account.');
  return { id: String(data), firebaseUid: user.uid, email: user.email, displayName: user.displayName, photoURL: user.photoURL, accessToken };
}
export async function getCurrentAppUserId(): Promise<string | null> {
  const identity = await getCurrentAppIdentity();
  return identity?.id ?? null;
}
