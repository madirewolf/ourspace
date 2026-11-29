import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The Supabase client, or null when the app runs fully offline (no
 * VITE_SUPABASE_* settings, or demo mode). Every caller must handle null:
 * offline mode keeps the original browser-only behavior.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const demo = new URLSearchParams(window.location.search).has("demo");

export const supabase: SupabaseClient | null =
  url && key && !demo
    ? createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      })
    : null;

export const cloudEnabled = supabase !== null;

export const MEDIA_BUCKET = "media";
