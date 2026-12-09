// POST /api/push/test: "Send my reminder now". Sends the signed-in user's own reminder, built from their own food,
// to their own phones (BUILD_PLAN Phase 12). Handy for a demo video. It cannot message anyone else, and it only ever
// sends the standard reminder wording.
import { jsonError } from "../../../../lib/api.ts";
import { singaporeToday } from "../../../../lib/expiry.ts";
import { pushConfigured, sendPush } from "../../../../lib/push-server.ts";
import { NOTHING_DUE_PAYLOAD, dueFromItems, reminderPayload } from "../../../../lib/reminders.ts";
import { userFromRequest } from "../../../../lib/server-supabase.ts";

export const maxDuration = 30;

const lastSent = new Map<string, number>(); // a small cool-down per user (resets when the server restarts)

export async function POST(req: Request): Promise<Response> {
  if (!pushConfigured()) return jsonError("Reminders are not set up yet.", 503);
  const user = await userFromRequest(req);
  if (!user) return jsonError("Please reload the page and try again.", 401);

  const now = Date.now();
  if (now - (lastSent.get(user.userId) ?? 0) < 20_000) return jsonError("Please wait a few seconds and try again.", 429);
  lastSent.set(user.userId, now);

  // Optional wait (0 to 10 seconds) so a demo has time to leave the app before the message arrives.
  let delaySeconds = 0;
  try {
    const body = await req.json();
    if (typeof body?.delaySeconds === "number" && Number.isFinite(body.delaySeconds)) delaySeconds = Math.min(10, Math.max(0, Math.round(body.delaySeconds)));
  } catch { /* no body: send now */ }
  if (delaySeconds > 0) await new Promise((r) => setTimeout(r, delaySeconds * 1000));

  const subs = await user.client.from("push_subscriptions").select("endpoint,p256dh,auth").limit(5);
  if (subs.error) return jsonError("Couldn't read your reminder settings.", 502);
  if (!subs.data || subs.data.length === 0) return jsonError("Turn reminders on first.", 400);

  const items = await user.client.from("items").select("name,expires").eq("status", "in_kitchen").not("expires", "is", null).limit(500);
  if (items.error) return jsonError("Couldn't read your food.", 502);
  const due = dueFromItems(items.data ?? [], singaporeToday());
  const payload = due.count > 0 ? reminderPayload(due.count, due.names, due.days) : NOTHING_DUE_PAYLOAD;

  const results = await Promise.all(subs.data.map((s) => sendPush(s, payload)));
  const sent = results.filter((r) => r === "sent").length;
  return Response.json({ sent, total: subs.data.length, preview: payload.body });
}
