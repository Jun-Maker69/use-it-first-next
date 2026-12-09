// Free tests for the database row mapping (no network). Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { diffItems, dietFromDb, dietToDb, itemToRow, rowToItem, type ItemRow } from "./db.ts";
import { chatBody } from "./schemas.ts";
import type { Item } from "./types.ts";

const base: Item = {
  id: "11111111-1111-4111-8111-111111111111", name: "milk", qty: "1 L", category: "dairy", bought: "2026-12-09",
  storage: "fridge", expires: "2026-12-14", expirySource: "estimated", status: "in_kitchen",
};

test("an item survives the trip to a row and back", () => {
  const full: Item = {
    ...base, condition: "fresh", conditionSigns: "firm", printedText: "14 DEC", labelType: "use_by", altDate: "2026-12-01",
    opened: "2026-12-10", resolvedOn: "2026-12-11", needsCheck: "low_confidence", estPriceSgd: 3, estWeightG: 1000,
  };
  assert.deepEqual(rowToItem(itemToRow(full)), full);
  assert.deepEqual(rowToItem(itemToRow(base)), base); // empty fields stay "not set"
});

test("long or empty text is trimmed to the database limits", () => {
  const row = itemToRow({ ...base, name: "x".repeat(100), qty: "q".repeat(50), conditionSigns: "c".repeat(200), printedText: "p".repeat(80) });
  assert.deepEqual([row.name.length, row.qty?.length, row.condition_signs?.length, row.printed_text?.length], [60, 30, 100, 40]);
  assert.equal(itemToRow({ ...base, name: "   " }).name, "food");
});

test("rows from the database: numbers can arrive as text", () => {
  const row = { ...itemToRow(base), est_price_sgd: "3.50", est_weight_g: 1000 } as ItemRow;
  assert.deepEqual([rowToItem(row).estPriceSgd, rowToItem(row).estWeightG], [3.5, 1000]);
});

test("diet names match the database check", () => {
  assert.equal(dietToDb("No pork"), "no_pork");
  assert.equal(dietToDb("Halal"), "halal");
  assert.deepEqual(dietFromDb(["no_pork", "halal", "bogus"]), ["Halal", "No pork"].reverse());
  assert.deepEqual(dietFromDb(null), []);
});

test("diff: only changed foods are saved, and removed foods are deleted", () => {
  const a = base, b = { ...base, id: "22222222-2222-4222-8222-222222222222", name: "eggs" };
  const d = diffItems([a, b], [{ ...a, qty: "half" }, { ...base, id: "33333333-3333-4333-8333-333333333333", name: "tofu" }]);
  assert.deepEqual(d.upsert.map((i) => i.name), ["milk", "tofu"]);
  assert.deepEqual(d.remove, [b.id]);
  assert.deepEqual(diffItems([a], [a]), { upsert: [], remove: [] });
});

test("chat request: item ids are accepted, bad ids are refused", () => {
  const ok = chatBody.safeParse({ mode: "recipe", question: "x", itemIds: [base.id] });
  assert.ok(ok.success && ok.data.items.length === 0);
  assert.ok(!chatBody.safeParse({ mode: "recipe", question: "x", itemIds: ["not-an-id"] }).success);
});
