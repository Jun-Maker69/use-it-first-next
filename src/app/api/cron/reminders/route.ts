// GET /api/cron/reminders: the daily job (BUILD_PLAN Phase 12). Vercel Cron calls this once a day.
// It asks the database who has food to use first, and sends each of those phones one reminder.
// It only runs for a caller that knows CRON_SECRET (Vercel adds it as a Bearer header).
import { createClient } from "@supabase/supabase-js";
import { jsonError } from "../../../../lib/api.ts";
import { singaporeToday } from "../../../../lib/expiry.ts";
import { sendPush, pushConfigured } from "../../../../lib/push-server.ts";
import { cronAuthorized, reminderPayload, type DueRow } from "../../../../lib/reminders.ts";

export const maxDuration = 60;

export async function GET(req: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!cronAuthorized(req.headers.get("authorization"), secret)) return jsonError("Not allowed.", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!pushConfigured() || !url || !key) return jsonError("Reminders are not set up yet.", 503);

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("get_due_reminders", { p_secret: secret, p_today: singaporeToday() });
  if (error) {
    console.error("[reminders] database read failed");
    return jsonError("Couldn't read the reminders.", 502);
  }

  const rows = (data ?? []) as DueRow[];
  let sent = 0, gone = 0, failed = 0;
  for (const row of rows) {
    const result = await sendPush(row, reminderPayload(row.due_count, row.names, row.days));
    if (result === "sent") sent++;
    else if (result === "gone") {
      gone++;
      await db.rpc("forget_push_endpoint", { p_secret: secret, p_endpoint: row.endpoint });
    } else failed++;
  }
  return Response.json({ phones: rows.length, sent, gone, failed });
}
