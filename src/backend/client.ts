import 'react-native-url-polyfill/auto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import type { Database } from './database.types';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://whdxuljzodbfeajmbfdt.supabase.co';
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_Sy4OdFYLMNLrXu4tkzGCiA_miHf_6k2';

let client: SupabaseClient<Database> | null = null;

const authStorage = Platform.OS === 'web'
  ? {
      getItem: async (key: string) => globalThis.localStorage.getItem(key),
      setItem: async (key: string, value: string) => { globalThis.localStorage.setItem(key, value); },
      removeItem: async (key: string) => { globalThis.localStorage.removeItem(key); },
    }
  : {
      getItem: (key: string) => SecureStore.getItemAsync(key),
      setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
      removeItem: (key: string) => SecureStore.deleteItemAsync(key),
    };

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabasePublishableKey);
}

export function getSupabase(): SupabaseClient {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to your environment.');
  }
  if (!client) {
    client = createClient(supabaseUrl, supabasePublishableKey, {
      // Firebase-authenticated users use Supabase Third-Party Auth. When no
      // Firebase user is signed in, Supabase Auth keeps using its own session.
      accessToken: async () => {
        const apps = getApps();
        if (!apps.length) return null;
        const firebaseUser = getAuth(apps[0]).currentUser;
        return firebaseUser ? firebaseUser.getIdToken() : null;
      },
      auth: {
        storage: authStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
        flowType: 'pkce',
      },
    });
  }
  return client;
}
