// Free tests for daily reminders (no network, no phones). Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { cronAuthorized, reminderPayload, urlBase64ToBytes, validSubscription } from "./reminders.ts";

test("message: counts, names, and 'and N more'", () => {
  assert.equal(reminderPayload(1, ["milk"]).body, "1 food to use first: milk");
  assert.equal(reminderPayload(2, ["milk", "spinach"]).body, "2 foods to use first: milk, spinach");
  assert.equal(reminderPayload(5, ["milk", "spinach", "tofu"]).body, "5 foods to use first: milk, spinach, tofu and 2 more");
  assert.equal(reminderPayload(3, null).body, "3 foods to use first");
  assert.deepEqual([reminderPayload(1, ["x"]).title, reminderPayload(1, ["x"]).url], ["MakanFirst", "/"]);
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
