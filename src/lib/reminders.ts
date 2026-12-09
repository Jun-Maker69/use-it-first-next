// Daily reminder messages and checks (BUILD_PLAN Phase 12). Pure: no network, easy to test.

export interface DueRow {
  endpoint: string;
  p256dh: string;
  auth: string;
  due_count: number;
  names: string[] | null;
  /** Days left for each name, in the same order (0 = today, 1 = tomorrow, negative = already expired). */
  days: number[] | null;
}

export interface PushPayload { title: string; body: string; url: string }

const joinNames = (names: string[]): string =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

function whenPhrase(day: number, plural: boolean): string {
  if (day < -1) return `expired ${-day} days ago`;
  if (day === -1) return "expired yesterday";
  if (day === 0) return plural ? "expire today" : "expires today";
  if (day === 1) return plural ? "expire tomorrow" : "expires tomorrow";
  return plural ? `expire in ${day} days` : `expires in ${day} days`;
}

/**
 * The morning message. Examples:
 *  "Your milk expires today."
 *  "Your milk and spinach expire tomorrow."
 *  "Your milk expired yesterday, and your spinach and tofu expire today. Plus 2 more."
 * Foods with the same number of days left are grouped into one clause.
 */
export function reminderPayload(count: number, names: string[] | null, days: number[] | null = null): PushPayload {
  const shown = (names ?? []).map((n) => n.trim()).filter(Boolean).slice(0, 3);
  const more = Math.max(0, count - shown.length);
  const moreText = shown.length > 0 && more > 0 ? ` Plus ${more} more.` : "";

  // Without the days left, say only that the food needs using first.
  if (shown.length === 0 || !days || days.length < shown.length) {
    const text = shown.length > 0
      ? `Your ${joinNames(shown)} ${shown.length === 1 ? "needs" : "need"} using first.`
      : `${count} ${count === 1 ? "food needs" : "foods need"} using first.`;
    return { title: "Food to use first", body: text + moreText, url: "/" };
  }

  const groups: Array<{ day: number; names: string[] }> = [];
  shown.forEach((name, i) => {
    const last = groups[groups.length - 1];
    if (last && last.day === days[i]) last.names.push(name);
    else groups.push({ day: days[i], names: [name] });
  });
  const clauses = groups.map((g, i) => `${i === 0 ? "Your" : "your"} ${joinNames(g.names)} ${whenPhrase(g.day, g.names.length > 1)}`);
  const sentence = clauses.length === 1
    ? clauses[0]
    : clauses.length === 2
      ? `${clauses[0]}, and ${clauses[1]}`
      : `${clauses.slice(0, -1).join(", ")}, and ${clauses[clauses.length - 1]}`;
  const soon = days.slice(0, shown.length).some((d) => d >= 0);
  return { title: soon ? "Food about to expire" : "Food has expired", body: `${sentence}.${moreText}`, url: "/" };
}

/** Sent by "Send my reminder now" when nothing is due, so the button always shows something. */
export const NOTHING_DUE_PAYLOAD: PushPayload = {
  title: "MakanFirst",
  body: "Nothing is about to expire today. Nice work!",
  url: "/",
};

/**
 * The same rule as the daily job in the database (get_due_reminders): food still in the kitchen that is already
 * expired (up to 6 days ago), or expires today or tomorrow. Sorted soonest first, with the first 3 names and their days left.
 */
export function dueFromItems(
  items: Array<{ name: string; expires: string | null }>, today: string,
): { count: number; names: string[]; days: number[] } {
  const dayMs = 86_400_000;
  const toDay = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d) / dayMs; };
  const due = items
    .filter((i): i is { name: string; expires: string } => i.expires != null)
    .map((i) => ({ name: i.name, left: toDay(i.expires) - toDay(today), expires: i.expires }))
    .filter((i) => i.left <= 1 && i.left >= -6)
    .sort((a, b) => a.expires.localeCompare(b.expires) || a.name.localeCompare(b.name));
  return { count: due.length, names: due.slice(0, 3).map((i) => i.name), days: due.slice(0, 3).map((i) => i.left) };
}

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
