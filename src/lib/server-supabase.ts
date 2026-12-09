// Server side: act as the signed-in user, using the token the browser sends (BUILD_PLAN 5.3, 7.2).
// Row Level Security still applies, so the server can only read this user's own rows.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface UserContext { client: SupabaseClient; userId: string }

export async function userFromRequest(req: Request): Promise<UserContext | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!url || !key || !token) return null;
  const client = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return { client, userId: data.user.id };
}
