import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function sanitizeSupabaseUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return trimmed.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

const isTestEnv = import.meta.env.MODE === 'test';
const supabaseUrl = isTestEnv ? '' : sanitizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
const supabaseAnonKey = isTestEnv ? '' : (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// Warm DNS/TLS to Supabase early so the first Sign In request skips connection setup.
if (isSupabaseConfigured && typeof document !== 'undefined') {
  try {
    const origin = new URL(supabaseUrl).origin;
    if (!document.querySelector(`link[rel="preconnect"][href="${origin}"]`)) {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = origin;
      link.crossOrigin = 'anonymous';
      document.head.appendChild(link);
    }
  } catch {
    // Ignore malformed URL or DOM restrictions.
  }
}

const TAB_ID_SESSION_KEY = 'clsl:auth-tab-id:v1';

function getTabAuthStorageKey(): string {
  const baseKey = 'sb-eclsl-tab-auth';
  if (typeof window === 'undefined') return baseKey;
  try {
    let tabId = window.sessionStorage.getItem(TAB_ID_SESSION_KEY);
    if (!tabId) {
      tabId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(TAB_ID_SESSION_KEY, tabId);
    }
    return `${baseKey}:${tabId}`;
  } catch {
    return baseKey;
  }
}

const tabAuthStorage =
  typeof window !== 'undefined'
    ? {
        getItem(key: string): string | null {
          try {
            return window.sessionStorage.getItem(key);
          } catch {
            return null;
          }
        },
        setItem(key: string, value: string): void {
          try {
            window.sessionStorage.setItem(key, value);
          } catch {
            // Ignore quota or privacy restrictions.
          }
        },
        removeItem(key: string): void {
          try {
            window.sessionStorage.removeItem(key);
          } catch {
            // Ignore privacy restrictions.
          }
        },
      }
    : undefined;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: getTabAuthStorageKey(),
        ...(tabAuthStorage ? { storage: tabAuthStorage } : {}),
      },
      realtime: {
        params: {
          eventsPerSecond: 5,
        },
      },
    })
  : null;

/** Creates a disposable non-persisting client (e.g. password re-checks) without churning the active session. */
export function createEphemeralSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
