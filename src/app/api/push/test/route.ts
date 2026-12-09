// POST /api/push/test: sends one test reminder to the signed-in user's own phones (BUILD_PLAN Phase 12).
// It sends fixed text only, to the caller's own saved addresses, so it cannot be used to message anyone else.
import { jsonError } from "../../../../lib/api.ts";
import { pushConfigured, sendPush } from "../../../../lib/push-server.ts";
import { TEST_PAYLOAD } from "../../../../lib/reminders.ts";
import { userFromRequest } from "../../../../lib/server-supabase.ts";

const lastSent = new Map<string, number>(); // a small cool-down per user (resets when the server restarts)

export async function POST(req: Request): Promise<Response> {
  if (!pushConfigured()) return jsonError("Reminders are not set up yet.", 503);
  const user = await userFromRequest(req);
  if (!user) return jsonError("Please reload the page and try again.", 401);

  const now = Date.now();
  if (now - (lastSent.get(user.userId) ?? 0) < 20_000) return jsonError("Please wait a few seconds and try again.", 429);
  lastSent.set(user.userId, now);

  const { data, error } = await user.client.from("push_subscriptions").select("endpoint,p256dh,auth").limit(5);
  if (error) return jsonError("Couldn't read your reminder settings.", 502);
  if (!data || data.length === 0) return jsonError("Turn reminders on first.", 400);

  const results = await Promise.all(data.map((s) => sendPush(s, TEST_PAYLOAD)));
  const sent = results.filter((r) => r === "sent").length;
  return Response.json({ sent, total: data.length });
}
