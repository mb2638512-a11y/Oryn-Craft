import 'react-native-url-polyfill/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import type { Database } from './database.types';
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://whdxuljzodbfeajmbfdt.supabase.co';
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_Sy4OdFYLMNLrXu4tkzGCiA_miHf_6k2';
let client: SupabaseClient<Database> | null = null;
export function isSupabaseConfigured(): boolean { return Boolean(supabaseUrl && supabasePublishableKey); }
export function getSupabase(): SupabaseClient<Database> {
  if (!supabaseUrl || !supabasePublishableKey) throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to your environment.');
  if (!client) client = createClient<Database>(supabaseUrl, supabasePublishableKey, {
    // Firebase is the sole identity provider. Supabase Auth sessions are disabled.
    accessToken: async () => {
      const apps = getApps();
      if (!apps.length) return null;
      const user = getAuth(apps[0]).currentUser;
      return user ? user.getIdToken() : null;
    },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
