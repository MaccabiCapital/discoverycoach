import { createClient } from "@supabase/supabase-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cached: any = null;

/**
 * Service-role Supabase client. Bypasses RLS — use ONLY in server routes
 * for system writes (e.g. inserting transcripts/scores from webhooks).
 * Never expose this to the browser.
 *
 * Typed as `any` for v0 — generate Database types via `supabase gen types`
 * once the schema stabilizes.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function admin(): any {
  if (!cached) {
    cached = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return cached;
}
