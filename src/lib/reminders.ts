// Daily reminder messages and checks (BUILD_PLAN Phase 12). Pure: no network, easy to test.

export interface DueRow {
  endpoint: string;
  p256dh: string;
  auth: string;
  due_count: number;
  names: string[] | null;
}

export interface PushPayload { title: string; body: string; url: string }

/** "2 foods to use first: milk, spinach" / "1 food to use first: milk" / "5 foods to use first: milk, spinach, tofu and 2 more" */
export function reminderPayload(count: number, names: string[] | null): PushPayload {
  const shown = (names ?? []).map((n) => n.trim()).filter(Boolean).slice(0, 3);
  const more = count - shown.length;
  const list = shown.length === 0 ? "" : ` ${shown.join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
  return {
    title: "MakanFirst",
    body: `${count} ${count === 1 ? "food" : "foods"} to use first${list ? ":" + list : ""}`,
    url: "/",
  };
}

export const TEST_PAYLOAD: PushPayload = { title: "MakanFirst", body: "Reminders are on. You'll get one each morning when food needs using.", url: "/" };

/** Is this a push address we are willing to send to? Real push services all use https. */
export function validSubscription(s: unknown): s is { endpoint: string; keys: { p256dh: string; auth: string } } {
  if (!s || typeof s !== "object") return false;
  const { endpoint, keys } = s as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  return typeof endpoint === "string" && endpoint.startsWith("https://") && endpoint.length >= 20 && endpoint.length <= 1000
    && !!keys && typeof keys.p256dh === "string" && keys.p256dh.length >= 20 && keys.p256dh.length <= 200
    && typeof keys.auth === "string" && keys.auth.length >= 8 && keys.auth.length <= 100;
}

/** The "Authorization: Bearer <secret>" check for the daily job. Vercel adds this header itself when CRON_SECRET is set. */
export function cronAuthorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !header?.startsWith("Bearer ")) return false;
  const given = header.slice(7).trim();
  if (given.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ secret.charCodeAt(i);
  return diff === 0;
}

/** Convert a base64url key (as shown by `web-push generate-vapid-keys`) into bytes for the browser. */
export function urlBase64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
