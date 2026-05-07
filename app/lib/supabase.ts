import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
let warnedMissing = false;

export function getSupabase(): SupabaseClient | null {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    if (!warnedMissing) {
      console.warn(
        "[supabase] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set — chat logging disabled."
      );
      warnedMissing = true;
    }
    return null;
  }
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}
