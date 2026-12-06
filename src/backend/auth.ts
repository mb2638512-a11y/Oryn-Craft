import { getSupabase } from './client';

export async function ensureOwnProfile() {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase.from('profiles').upsert({
    id: user.id,
    display_name: (user.user_metadata?.display_name as string) || user.email?.split('@')[0] || 'Creator',
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

export async function signUpWithEmail(email: string, password: string, displayName = '') {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data: { display_name: displayName.trim() }, emailRedirectTo: 'oryn-craft://auth/callback' },
  });
  if (error) throw error;

  if (data.session) await ensureOwnProfile();
  return data;
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await getSupabase().auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw error;
  await ensureOwnProfile();
  return data;
}

export async function signOut() {
  const { error } = await getSupabase().auth.signOut();
  if (error) throw error;
}

export async function getCurrentSession() {
  const { data, error } = await getSupabase().auth.getSession();
  if (error) throw error;
  if (data.session) await ensureOwnProfile();
  return data.session;
}

export function subscribeToAuthChanges(callback: Parameters<ReturnType<typeof getSupabase>['auth']['onAuthStateChange']>[0]) {
  return getSupabase().auth.onAuthStateChange(callback);
}
