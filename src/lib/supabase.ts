// Supabase client for the browser (BUILD_PLAN 7.1). Each phone gets its own private anonymous account.
// Only the public URL and anon key are used here. Row Level Security keeps every user's rows private.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function supabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

let client: SupabaseClient | null = null;
export function getSupabase(): SupabaseClient {
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  return client;
}

/** Signs in anonymously the first time, then reuses the saved session. Returns the user id. */
export async function ensureSession(): Promise<string> {
  const sb = getSupabase();
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: created, error } = await sb.auth.signInAnonymously();
  if (error || !created.user) throw new Error(error?.message ?? "Couldn't sign in");
  return created.user.id;
}

/** Header for our own API routes, so the server knows which user is asking. */
export async function authHeader(): Promise<Record<string, string>> {
  if (!supabaseConfigured()) return {};
  const { data } = await getSupabase().auth.getSession();
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
}
