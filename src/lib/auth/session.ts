import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Ends the Supabase session for this browser and clears its auth cookies.
// Server Actions call this; there is no app-owned token to revoke any more.
export async function destroySession() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
}
