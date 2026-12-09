// Free tests for daily reminders (no network, no phones). Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { cronAuthorized, reminderPayload, urlBase64ToBytes, validSubscription } from "./reminders.ts";

test("message: plain sentences with the days left", () => {
  const body = (count: number, names: string[], days: number[]) => reminderPayload(count, names, days).body;
  assert.equal(body(1, ["milk"], [0]), "Your milk expires today.");
  assert.equal(body(1, ["milk"], [1]), "Your milk expires tomorrow.");
  assert.equal(body(1, ["milk"], [-1]), "Your milk expired yesterday.");
  assert.equal(body(1, ["milk"], [-3]), "Your milk expired 3 days ago.");
  assert.equal(body(2, ["milk", "spinach"], [1, 1]), "Your milk and spinach expire tomorrow.");
  assert.equal(body(3, ["milk", "spinach", "tofu"], [0, 0, 0]), "Your milk, spinach and tofu expire today.");
  assert.equal(body(2, ["milk", "spinach"], [-1, 0]), "Your milk expired yesterday, and your spinach expires today.");
  assert.equal(body(3, ["milk", "spinach", "tofu"], [-1, 0, 1]), "Your milk expired yesterday, your spinach expires today, and your tofu expires tomorrow.");
  assert.equal(body(5, ["milk", "spinach", "tofu"], [0, 0, 1]), "Your milk and spinach expire today, and your tofu expires tomorrow. Plus 2 more.");
});

test("message: titles, and a safe fallback when the days are missing", () => {
  assert.equal(reminderPayload(1, ["milk"], [0]).title, "Food about to expire");
  assert.equal(reminderPayload(2, ["milk", "tofu"], [-2, -1]).title, "Food has expired");
  assert.equal(reminderPayload(2, ["milk", "tofu"], [-2, 1]).title, "Food about to expire");
  assert.equal(reminderPayload(2, ["milk", "spinach"], null).body, "Your milk and spinach need using first.");
  assert.equal(reminderPayload(1, ["milk"], null).body, "Your milk needs using first.");
  assert.equal(reminderPayload(4, null, null).body, "4 foods need using first.");
  assert.equal(reminderPayload(1, [], [0]).body, "1 food needs using first.");
  assert.equal(reminderPayload(1, ["milk"], [0]).url, "/");
  assert.ok(reminderPayload(3, ["milk", "spinach", "tofu"], [-1, 0, 1]).body.length < 160, "stays short enough for a phone notification");
});

test("the daily job only answers the right secret", () => {
  const secret = "a".repeat(32);
  assert.equal(cronAuthorized(`Bearer ${secret}`, secret), true);
  assert.equal(cronAuthorized(`Bearer ${"b".repeat(32)}`, secret), false);
  assert.equal(cronAuthorized(`Bearer short`, secret), false);
  assert.equal(cronAuthorized(null, secret), false);
  assert.equal(cronAuthorized(secret, secret), false, "needs the Bearer word");
  assert.equal(cronAuthorized(`Bearer ${secret}`, undefined), false, "no secret set means nobody gets in");
  assert.equal(cronAuthorized("Bearer ", ""), false);
  assert.equal(cronAuthorized(`Bearer ${"x".repeat(8)}`, "x".repeat(8)), false, "a short secret is refused");
});

test("only real push addresses are accepted", () => {
  const good = { endpoint: "https://fcm.googleapis.com/fcm/send/abcdefghij", keys: { p256dh: "p".repeat(40), auth: "a".repeat(16) } };
  assert.equal(validSubscription(good), true);
  assert.equal(validSubscription({ ...good, endpoint: "http://insecure.example.com/push-address" }), false);
  assert.equal(validSubscription({ ...good, endpoint: "https://x" }), false);
  assert.equal(validSubscription({ ...good, keys: { p256dh: "short", auth: "a".repeat(16) } }), false);
  assert.equal(validSubscription(null), false);
  assert.equal(validSubscription("https://fcm.googleapis.com/x"), false);
});

test("a reminder key in base64url form turns into bytes", () => {
  const bytes = urlBase64ToBytes("SGVsbG8tXw"); // "Hello-_" (a '-' and '_' in base64url)
  assert.deepEqual(Array.from(bytes).slice(0, 5), [72, 101, 108, 108, 111]);
});
