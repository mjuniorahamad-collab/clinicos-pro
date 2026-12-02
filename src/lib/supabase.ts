import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

/**
 * Browser client with a persisted session. A single instance is shared across
 * the page so the realtime socket and the auth listener never fight each other.
 */
let browserClient: SupabaseClient | null = null;

export function supabaseBrowser(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (browserClient) return browserClient;

  browserClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: typeof window !== 'undefined',
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'clinicos-auth',
    },
    realtime: { params: { eventsPerSecond: 10 } },
  });

  return browserClient;
}

/** Legacy export kept for compatibility with the original page. */
export const supabase = supabaseBrowser();
