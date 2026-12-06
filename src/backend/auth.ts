import { getSupabase } from './client';

export async function signUpWithEmail(email: string, password: string, displayName = '') {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data: { display_name: displayName.trim() } },
  });
  if (error) throw error;

  if (data.user) {
    const { error: profileError } = await supabase.from('profiles').upsert({
      id: data.user.id,
      display_name: displayName.trim() || email.split('@')[0],
    }, { onConflict: 'id' });
    if (profileError) throw profileError;
  }
  return data;
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await getSupabase().auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const { error } = await getSupabase().auth.signOut();
  if (error) throw error;
}

export async function getCurrentSession() {
  const { data, error } = await getSupabase().auth.getSession();
  if (error) throw error;
  return data.session;
}

export function subscribeToAuthChanges(callback: Parameters<ReturnType<typeof getSupabase>['auth']['onAuthStateChange']>[0]) {
  return getSupabase().auth.onAuthStateChange(callback);
}
