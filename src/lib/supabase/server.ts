import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabasePublishableKey, supabaseUrl } from "./config";

// A request-scoped Supabase client that reads and writes the auth cookies.
// Server Components cannot set cookies; the try/catch is the documented pattern
// so a read that triggers a token refresh in a Server Component does not throw —
// middleware (src/proxy.ts) is what actually rotates and persists the session.
export async function createSupabaseServerClient() {
  const store = await cookies();

  return createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return store.getAll();
      },
      setAll(items) {
        try {
          for (const { name, value, options } of items) {
            store.set(name, value, options);
          }
        } catch {
          // Called from a Server Component render; middleware handles refresh.
        }
      },
    },
  });
}
