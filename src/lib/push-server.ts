// Sends web push messages. SERVER ONLY: the private key comes from VAPID_PRIVATE_KEY and must never reach the browser.
import { sendNotification, setVapidDetails } from "web-push";
import type { PushPayload } from "./reminders.ts";

export function pushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let ready = false;
function setup() {
  if (ready) return;
  setVapidDetails(
    process.env.VAPID_SUBJECT || "https://use-it-first-next.vercel.app",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  ready = true;
}

export type SendResult = "sent" | "gone" | "failed";

/** "gone" means the phone turned reminders off or removed the app: the address should be deleted. */
export async function sendPush(sub: { endpoint: string; p256dh: string; auth: string }, payload: PushPayload): Promise<SendResult> {
  setup();
  try {
    await sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 60 * 60 * 12, urgency: "normal" },
    );
    return "sent";
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("[push] send failed", status ?? "error");
    return "failed";
  }
}
