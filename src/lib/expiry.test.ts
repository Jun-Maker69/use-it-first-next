// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  addDays, baseDays, daysLeft, estimateExpiry, findDuplicate, markOpened, moveStorage,
  normalizeName, priceAndWeight, singaporeToday, thawedDays,
} from "./expiry.ts";
import type { Condition, Item, ShelfLifeData } from "./types.ts";

function load(file: string) {
  const raw = JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), "utf8"));
  return Object.fromEntries(Object.entries(raw).filter(([k]) => !k.startsWith("_")));
}
const data = { foods: load("shelf-life.json"), categories: load("category-defaults.json") } as unknown as ShelfLifeData;

const T = "2026-12-08";
const item = (o: Partial<Item>): Item => ({
  id: "1", name: "milk", qty: "1 L", category: "dairy", bought: T, storage: "fridge",
  expires: null, expirySource: "estimated", status: "in_kitchen", ...o,
});

test("data files: every food and category is complete", () => {
  for (const [name, e] of Object.entries({ ...data.foods, ...data.categories })) {
    for (const k of ["fridge", "freezer", "pantry"] as const) {
      assert.ok(e[k] === null || (Number.isInteger(e[k]) && e[k]! > 0), `${name}.${k}`);
    }
    assert.ok(e.priceSgd >= 0 && e.weightG > 0, `${name} price/weight`);
  }
  assert.equal(Object.keys(data.categories).length, 13);
  assert.ok(Object.keys(data.foods).length >= 50);
});

test("done-when: spinach bought today, fridge → 3 days", () => {
  const e = estimateExpiry(data, { name: "spinach", category: "vegetable", storage: "fridge", bought: T });
  assert.equal(e.expires, "2026-12-11");
  assert.equal(e.expirySource, "estimated");
});

test("done-when: milk opened today → 5 days", () => {
  const m = markOpened(data, item({ expires: addDays(T, 7) }), T);
  assert.equal(m.expires, "2026-12-13");
  assert.equal(m.opened, T);
});

test("done-when: chicken from freezer to fridge today → 2 days", () => {
  const c = item({ name: "chicken thigh", category: "meat", storage: "freezer", expires: addDays(T, 120) });
  assert.equal(moveStorage(data, c, "fridge", T).expires, "2026-12-10");
});

test("done-when: Singapore date just after midnight", () => {
  // 00:30 on 9 Dec in Singapore = 16:30 on 8 Dec UTC
  assert.equal(singaporeToday(new Date("2026-12-08T16:30:00Z")), "2026-12-09");
  assert.equal(singaporeToday(new Date("2026-12-08T15:59:00Z")), "2026-12-08");
});

test("condition only shortens, and only for fruit and vegetables", () => {
  const f = (condition: Condition, extra = {}) =>
    estimateExpiry(data, { name: "banana", category: "fruit", storage: "fridge", bought: T, condition, ...extra }).expires;
  assert.equal(f("fresh"), "2026-12-13");
  assert.equal(f("ripe"), "2026-12-10");      // 5 ÷ 2 = 2
  assert.equal(f("overripe"), "2026-12-09");
  assert.equal(f("wilting"), "2026-12-09");
  assert.equal(f("spoiled"), "2026-12-08");
  assert.equal(f("fresh", { daysLeftHint: 2 }), "2026-12-10");   // hint shortens
  assert.equal(f("fresh", { daysLeftHint: 30 }), "2026-12-13");  // hint never lengthens
  // meat ignores condition and hint, except spoiled
  const meat = (condition: Condition) =>
    estimateExpiry(data, { name: "beef", category: "meat", storage: "fridge", bought: T, condition, daysLeftHint: 1 });
  assert.equal(meat("overripe").expires, "2026-12-11");
  assert.equal(meat("spoiled").expires, "2026-12-08");
  assert.equal(meat("spoiled").needsCheck, "spoiled");
});

test("label date and user date", () => {
  const label = estimateExpiry(data, { name: "milk", category: "dairy", storage: "fridge", bought: T, labelDate: "2026-12-20" });
  assert.deepEqual([label.expires, label.expirySource], ["2026-12-20", "label"]);
  const user = estimateExpiry(data, { name: "milk", category: "dairy", storage: "fridge", bought: T, labelDate: "2026-12-20", userDate: "2026-12-15" });
  assert.deepEqual([user.expires, user.expirySource], ["2026-12-15", "user"]);
});

test("opened pack on a label date: the sooner date wins", () => {
  const e = estimateExpiry(data, { name: "milk", category: "dairy", storage: "fridge", bought: T, labelDate: "2026-12-20", opened: "2026-12-08" });
  assert.equal(e.expires, "2026-12-13");
});

test("lookup order: table → learned → AI → category default", () => {
  assert.equal(baseDays(data, "spinach", "vegetable", "fridge"), 3);
  assert.equal(baseDays(data, "dragonfruit", "fruit", "fridge", { learned: { dragonfruit: { fridge: 6, freezer: null, pantry: null } }, aiTypical: { fridge: 9, freezer: null, pantry: null } }), 6);
  assert.equal(baseDays(data, "dragonfruit", "fruit", "fridge", { aiTypical: { fridge: 9, freezer: null, pantry: null } }), 9);
  assert.equal(baseDays(data, "dragonfruit", "fruit", "fridge"), 5);
  assert.equal(baseDays(data, "rice", "grain", "fridge"), null);
});

test("food kept somewhere it normally isn't → no_date check", () => {
  const e = estimateExpiry(data, { name: "mystery grain", category: "grain", storage: "fridge", bought: T });
  assert.deepEqual([e.expires, e.needsCheck], [null, "no_date"]);
});

test("moving storage", () => {
  const spinach = item({ name: "spinach", category: "vegetable", expires: "2026-12-11" });
  assert.equal(moveStorage(data, spinach, "freezer", T).expires, addDays(T, 240));
  const labelled = item({ name: "spinach", category: "vegetable", expires: "2026-12-11", expirySource: "label" });
  assert.equal(moveStorage(data, labelled, "freezer", T).expires, "2026-12-11"); // label date kept
  assert.equal(thawedDays(data, { name: "bread", category: "bread" }), 3);
  assert.equal(thawedDays(data, { name: "prawn", category: "seafood" }), 2);
});

test("same item twice: capitals and plurals ignored, only in_kitchen", () => {
  assert.equal(normalizeName(" Eggs "), "egg");
  assert.equal(normalizeName("Tomatoes"), "tomato");
  assert.equal(normalizeName("berries"), "berry");
  const items = [item({ id: "a", name: "egg", status: "used" }), item({ id: "b", name: "Egg" })];
  assert.equal(findDuplicate(items, "eggs")?.id, "b");
  assert.equal(findDuplicate(items, "milk"), undefined);
});

test("price and weight: table, then category default", () => {
  assert.deepEqual(priceAndWeight(data, "eggs", "egg"), { estPriceSgd: 3.5, estWeightG: 600 });
  assert.deepEqual(priceAndWeight(data, "romanesco", "vegetable"), { estPriceSgd: 2, estWeightG: 250 });
});

test("daysLeft", () => {
  assert.equal(daysLeft("2026-12-10", T), 2);
  assert.equal(daysLeft("2026-12-07", T), -1);
});
