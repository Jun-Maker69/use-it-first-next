// Free tests for the busy-retry logic (no Gemini calls). Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { AiError, modelList, withFallback } from "./gemini.ts";

const noWait = async () => {};
const busy = () => new AiError("busy", "busy");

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
