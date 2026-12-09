// Small helpers shared by the three API routes.
import { AiError } from "./gemini.ts";
import { consumeQuota, type UsageKind } from "./quota.ts";
import { userFromRequest, type UserContext } from "./server-supabase.ts";
import { supabaseConfigured } from "./supabase.ts";

export function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

/**
 * Who is asking, and are they still within their hourly limit? (BUILD_PLAN 9.2)
 * - With a database: the request must carry a valid sign-in, and one call is counted against the limit.
 * - Without one (a teammate running it locally with their own key): no sign-in, no limit.
 * Call this AFTER checking the input, so a bad request doesn't use up a call.
 */
export async function authorize(req: Request, kind: UsageKind): Promise<{ user: UserContext | null } | Response> {
  if (!supabaseConfigured()) return { user: null };
  const user = await userFromRequest(req);
  if (!user) return jsonError("Please reload the page and try again.", 401);
  const quota = await consumeQuota(user, kind);
  if (quota === "limited") {
    return Response.json(
      { error: "You've reached the hourly limit. Try again in a bit." },
      { status: 429, headers: { "Retry-After": "3600" } },
    );
  }
  if (quota === "error") return jsonError("Couldn't check your limit, try again.", 503);
  return { user };
}

/** Friendly message for the user. The real reason goes to the server log only (never the key, never the photo). */
export function aiErrorResponse(err: unknown): Response {
  if (err instanceof AiError) {
    console.error("[ai]", err.kind, err.message);
    if (err.kind === "busy") return jsonError("Busy right now, try again in a minute.", 503);
    if (err.kind === "limit") {
      return err.daily
        ? jsonError("Today's free AI limit is used up. It resets in the afternoon (Singapore time).", 429)
        : jsonError("Too many asks at once. Try again in a minute.", 429);
    }
    if (err.kind === "config") return jsonError("The app isn't set up yet.", 500);
  } else {
    console.error("[ai] unexpected", err instanceof Error ? err.name : "error");
  }
  return jsonError("Couldn't read that, try again.", 502);
}
