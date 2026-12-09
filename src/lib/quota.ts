// Hourly limits per user (BUILD_PLAN 9.2). The counting happens in the database (consume_ai_quota in schema.sql),
// so a user can't reset their own count.
import type { UserContext } from "./server-supabase.ts";

export type UsageKind = "scan" | "chat" | "scan_date";

/** Calls allowed per user per hour. */
export const HOURLY_LIMITS: Record<UsageKind, number> = { scan: 10, chat: 30, scan_date: 30 };

export type QuotaResult = "ok" | "limited" | "error";

export async function consumeQuota(user: UserContext, kind: UsageKind): Promise<QuotaResult> {
  const { data, error } = await user.client.rpc("consume_ai_quota", { p_kind: kind, p_limit: HOURLY_LIMITS[kind] });
  if (error) {
    console.error("[quota] check failed:", error.message);
    return "error";
  }
  return data === true ? "ok" : "limited";
}
