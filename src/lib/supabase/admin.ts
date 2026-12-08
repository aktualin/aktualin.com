import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseServiceRoleKey, supabaseUrl } from "./config";

// Service-role client for the Auth Admin API (create/update/delete users).
// It bypasses RLS and can mint sessions, so it is only ever imported from
// Server Actions and scripts — never from a Client Component.
export function createSupabaseAdminClient() {
  return createClient(supabaseUrl(), supabaseServiceRoleKey(), {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
