import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const isTestEnv = import.meta.env.MODE === 'test';
const supabaseUrl = isTestEnv ? '' : (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = isTestEnv ? '' : (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;
