// Free tests for the busy-retry logic (no Gemini calls). Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { AiError, classifyGeminiError, modelList, withFallback } from "./gemini.ts";

const noWait = async () => {};
const busy = () => new AiError("busy", "busy");
const limit = (daily = false) => new AiError("limit", "limit", daily);

test("a busy answer is retried once on the main model", async () => {
  const seen: string[] = [];
  const out = await withFallback(["main", "backup"], async (m) => { seen.push(m); if (seen.length === 1) throw busy(); return "ok"; }, noWait);
  assert.deepEqual([out, seen], ["ok", ["main", "main"]]);
});

test("if the main model stays busy, the backup model is tried", async () => {
  const seen: string[] = [];
  const out = await withFallback(["main", "backup"], async (m) => { seen.push(m); if (m === "main") throw busy(); return "from backup"; }, noWait);
  assert.deepEqual([out, seen], ["from backup", ["main", "main", "backup"]]);
});

test("if everything is busy, the busy error is thrown (the app shows 'Busy right now')", async () => {
  await assert.rejects(withFallback(["main", "backup"], async () => { throw busy(); }, noWait), (e: AiError) => e.kind === "busy");
});

test("other errors stop at once, with no retry", async () => {
  let calls = 0;
  await assert.rejects(withFallback(["main", "backup"], async () => { calls++; throw new AiError("failed", "bad"); }, noWait), (e: AiError) => e.kind === "failed");
  assert.equal(calls, 1);
});

test("model list: main first, backup second, no duplicates, backup can be switched off", () => {
  assert.deepEqual(modelList({}), ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
  assert.deepEqual(modelList({ GEMINI_MODEL: "a", GEMINI_FALLBACK_MODEL: "b" }), ["a", "b"]);
  assert.deepEqual(modelList({ GEMINI_MODEL: "a", GEMINI_FALLBACK_MODEL: "a" }), ["a"]);
  assert.deepEqual(modelList({ GEMINI_MODEL: "a", GEMINI_FALLBACK_MODEL: "" }), ["a"]);
});

test("a 429 limit goes straight to the backup model, with no retry on the main one", async () => {
  const seen: string[] = [];
  const out = await withFallback(["main", "backup"], async (m) => { seen.push(m); if (m === "main") throw limit(true); return "from backup"; }, noWait);
  assert.deepEqual([out, seen], ["from backup", ["main", "backup"]]);
});

test("limit on every model: a limit error, daily only if every model is at its daily limit", async () => {
  await assert.rejects(withFallback(["a", "b"], async () => { throw limit(true); }, noWait), (e: AiError) => e.kind === "limit" && e.daily === true);
  await assert.rejects(withFallback(["a", "b"], async (m) => { throw limit(m === "a"); }, noWait), (e: AiError) => e.kind === "limit" && e.daily === false);
});

test("a limit on one model and busy on the other reads as busy", async () => {
  await assert.rejects(withFallback(["a", "b"], async (m) => { throw m === "a" ? limit(true) : busy(); }, noWait), (e: AiError) => e.kind === "busy");
});

test("Google's error text: 429 is a limit, per-day wording marks the daily one, 503 is busy", () => {
  const daily = classifyGeminiError(429, '{"error":{"code":429,"details":[{"violations":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}]}}');
  assert.deepEqual([daily.kind, daily.daily], ["limit", true]);
  const minute = classifyGeminiError(429, '{"error":{"code":429,"details":[{"violations":[{"quotaId":"GenerateRequestsPerMinutePerProjectPerModel-FreeTier"}]}]}}');
  assert.deepEqual([minute.kind, minute.daily], ["limit", false]);
  assert.equal(classifyGeminiError(503, "overloaded").kind, "busy");
  assert.equal(classifyGeminiError(404, "no such model").kind, "failed");
  assert.equal(classifyGeminiError(undefined, "").kind, "failed");
});
