"use client";
// Turning daily reminders on and off in this browser (BUILD_PLAN Phase 12).
import { urlBase64ToBytes } from "./reminders.ts";
import { authHeader, getSupabase } from "./supabase.ts";

export type ReminderSupport =
  | "ready"           // can turn on
  | "needs-install"   // iPhone or iPad Safari: add to the Home Screen first
  | "unsupported"     // this browser cannot do web push
  | "no-key";         // the app has no reminder key set up yet

export const vapidPublicKey = (): string => process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function isIosDevice(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isInstalled(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function reminderSupport(): ReminderSupport {
  if (!vapidPublicKey()) return "no-key";
  if (isIosDevice() && !isInstalled()) return "needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  return "ready";
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

/** Is this browser already subscribed? */
export async function currentlyOn(): Promise<boolean> {
  if (reminderSupport() !== "ready" || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return !!(reg && (await reg.pushManager.getSubscription()));
}

/** Must be called from a tap. Returns an error message for the user, or null on success. */
export async function turnOn(): Promise<string | null> {
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return "Reminders are blocked. Allow notifications for MakanFirst in your phone's settings, then try again.";
    const reg = await registration();
    const sub = (await reg.pushManager.getSubscription())
      ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToBytes(vapidPublicKey()) }));
    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return "This phone could not make a reminder address.";
    const { error } = await getSupabase().from("push_subscriptions").upsert({
      endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth,
    });
    if (error) {
      await sub.unsubscribe();
      return "Couldn't save your reminder. Check your internet and try again.";
    }
    return null;
  } catch {
    return "Couldn't turn on reminders on this phone.";
  }
}

export async function turnOff(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await getSupabase().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

/** Asks the server to send one test reminder to this user's phones. Returns a message for the user. */
export async function sendTest(delaySeconds = 0): Promise<string> {
  try {
    // The server waits, not this page, so the message still arrives if the user has already left the app.
    const res = await fetch("/api/push/test", {
      method: "POST",
      headers: { "content-type": "application/json", ...(await authHeader()) },
      body: JSON.stringify({ delaySeconds }),
    });
    const data = await res.json();
    if (!res.ok) return data.error ?? "Couldn't send a test.";
    return data.sent > 0 ? `Sent: "${data.preview}"` : "It could not be delivered. Turn reminders off and on again.";
  } catch {
    return "No internet. Try again when you're back online.";
  }
}
