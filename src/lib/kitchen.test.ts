// Tests for what the screens do to the item list. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyBoughtChoice, createItem, defaultStorage, demoKitchen, emojiFor, formatDay, groupItems, iconFor, isStale, itemTag,
  makeLeftover, markThrown, searchItems, markUsed, preTicked, savingsStats, undoResolve,
} from "./kitchen.ts";
import { shelfLifeData as data } from "./shelf-life.ts";
import type { Item } from "./types.ts";

const T = "2026-12-09";
let n = 0;
const mk = (o: Partial<Item>): Item => ({
  id: `i${++n}`, name: "milk", qty: "1 L", category: "dairy", bought: T, storage: "fridge",
  expires: "2026-12-20", expirySource: "estimated", status: "in_kitchen", estPriceSgd: 3, estWeightG: 1000, ...o,
});

test("groups: use today / this week / later, soonest first, only food still in the kitchen", () => {
  const g = groupItems([
    mk({ id: "a", expires: "2026-12-07" }),             // expired
    mk({ id: "b", expires: "2026-12-10" }),             // tomorrow
    mk({ id: "c", expires: "2026-12-12" }),             // 3 days
    mk({ id: "d", expires: "2026-12-30" }),             // 21 days
    mk({ id: "e", expires: "2026-12-16" }),             // 7 days
    mk({ id: "f", expires: "2026-12-17" }),             // 8 days
    mk({ id: "x", expires: "2026-12-09", status: "used" }),
    mk({ id: "y", expires: "2026-12-30", condition: "overripe" }), // condition pulls it to today
  ], T);
  assert.deepEqual(g.today.map((i) => i.id), ["a", "b", "y"].sort((p, q) => (p === "y" ? 1 : q === "y" ? -1 : p.localeCompare(q))));
  assert.deepEqual(g.week.map((i) => i.id), ["c", "e"]);
  assert.deepEqual(g.later.map((i) => i.id), ["f", "d"]);
});

test("tags and colours (6.3): plain words", () => {
  const tag = (o: Partial<Item>) => itemTag(mk(o), T);
  assert.deepEqual([tag({ expires: "2026-12-08" }).tone, tag({ expires: "2026-12-08" }).label], ["red", "Expired yesterday"]);
  assert.equal(tag({ expires: "2026-12-06" }).label, "Expired 3 days ago");
  assert.deepEqual([tag({ expires: "2026-12-09" }).tone, tag({ expires: "2026-12-09" }).label], ["orange", "Expires today"]);
  assert.deepEqual([tag({ expires: "2026-12-10" }).tone, tag({ expires: "2026-12-10" }).label], ["orange", "Expires tomorrow"]);
  assert.deepEqual([tag({ expires: "2026-12-14" }).tone, tag({ expires: "2026-12-14" }).label], ["green", "5 days left"]);
  assert.equal(tag({ expires: "2026-12-30" }).label, "3 weeks left");
  assert.equal(tag({ expires: "2027-06-09" }).label, "6 months left");
  assert.equal(tag({ condition: "overripe" }).label, "Very ripe. Use now");
  assert.equal(tag({ condition: "wilting" }).label, "Wilting. Use today");
  const mould = tag({ category: "bread", condition: "spoiled" });
  assert.equal(mould.label, "Looks bad. Throw away");
  assert.match(mould.hint ?? "", /whole loaf/);
  assert.equal(tag({ expires: "2026-12-01" }).label, "Still have this?");
  assert.equal(tag({ expires: null }).label, "No date yet");
});

test("still have this: only 7+ days past the date", () => {
  assert.equal(isStale(mk({ expires: "2026-12-02" }), T), true);
  assert.equal(isStale(mk({ expires: "2026-12-03" }), T), false);
});

test("used, thrown and undo", () => {
  const i = mk({});
  assert.deepEqual([markUsed(i, T).status, markUsed(i, T).resolvedOn], ["used", T]);
  assert.equal(markThrown(i, T).status, "thrown");
  const back = undoResolve(markUsed(i, T));
  assert.deepEqual([back.status, back.resolvedOn], ["in_kitchen", null]);
});

test("leftovers: cooked, fridge, 3 days, no price", () => {
  const l = makeLeftover(data, " curry ", T, "L1");
  assert.deepEqual([l.name, l.category, l.storage, l.expires, l.estPriceSgd], ["Leftover curry", "cooked", "fridge", "2026-12-12", 0]);
});

test("add by name: storage, date, price and weight are filled in", () => {
  const e = createItem(data, { id: "1", name: "Eggs", category: "egg", bought: T });
  assert.deepEqual([e.storage, e.expires, e.estPriceSgd, e.estWeightG], ["fridge", "2026-12-30", 3.5, 600]);
  const r = createItem(data, { id: "2", name: "jasmine rice", category: "grain", bought: T });
  assert.deepEqual([r.storage, r.expires], ["pantry", "2027-06-07"]);
  assert.equal(defaultStorage(data, "jasmine rice", "grain"), "pantry");
});

test("Bought choice moves estimated dates only", () => {
  const items = [mk({ id: "e", expires: "2026-12-12" }), mk({ id: "l", expires: "2026-12-12", expirySource: "label" })];
  const [e, l] = applyBoughtChoice(items, "today", "week");
  assert.deepEqual([e.bought, e.expires], ["2026-12-02", "2026-12-05"]);
  assert.deepEqual([l.bought, l.expires], ["2026-12-02", "2026-12-12"]);
  const back = applyBoughtChoice([e], "week", "today")[0];
  assert.deepEqual([back.bought, back.expires], [T, "2026-12-12"]);
});

test("Cook: the 3 soonest usable foods are pre-ticked", () => {
  const ids = preTicked([
    mk({ id: "old", expires: "2026-12-01" }), mk({ id: "bad", condition: "spoiled", expires: "2026-12-10" }),
    mk({ id: "a", expires: "2026-12-12" }), mk({ id: "b", expires: "2026-12-10" }),
    mk({ id: "c", expires: "2026-12-30" }), mk({ id: "d", expires: "2026-12-11" }), mk({ id: "gone", status: "used", expires: "2026-12-10" }),
  ], T);
  assert.deepEqual(ids, ["b", "d", "a"]);
});

test("savings: week, all time, 7-day bars, rescue rate", () => {
  const items = [
    mk({ status: "used", resolvedOn: T, estPriceSgd: 4, estWeightG: 500 }),
    mk({ status: "used", resolvedOn: "2026-12-05", estPriceSgd: 6, estWeightG: 1500 }),
    mk({ status: "used", resolvedOn: "2026-11-20", estPriceSgd: 10, estWeightG: 1000 }), // older than a week
    mk({ status: "thrown", resolvedOn: T }),
    mk({ status: "in_kitchen" }),
  ];
  const s = savingsStats(items, T);
  assert.deepEqual([s.week.usd, s.week.kg, s.week.used, s.week.thrown], [10, 2, 2, 1]);
  assert.deepEqual([s.allTime.usd, s.allTime.used], [20, 3]);
  assert.equal(s.rescueRate, 67);
  assert.equal(s.days.length, 7);
  assert.deepEqual([s.days[6].date, s.days[6].usd], [T, 4]);
  assert.equal(s.days.find((d) => d.date === "2026-12-05")?.usd, 6);
  assert.equal(savingsStats([], T).rescueRate, null);
});

test("done-when (Phase 8): 3 used + 1 thrown = 75% rescue rate", () => {
  const items = [1, 2, 3].map(() => mk({ status: "used", resolvedOn: T })).concat(mk({ status: "thrown", resolvedOn: T }));
  assert.equal(savingsStats(items, T).rescueRate, 75);
});

test("search: finds food in the kitchen, ignores plurals and capitals, skips finished food", () => {
  const items = [mk({ id: "a", name: "Eggs" }), mk({ id: "b", name: "egg noodles", expires: "2026-12-10" }), mk({ id: "c", name: "eggs", status: "used" }), mk({ id: "d", name: "milk" })];
  assert.deepEqual(searchItems(items, "egg").map((i) => i.id), ["b", "a"]);
  assert.deepEqual(searchItems(items, " EGGS ").map((i) => i.id), ["b", "a"]);
  assert.deepEqual(searchItems(items, "rice"), []);
  assert.deepEqual(searchItems(items, "   "), []);
});

test("pictures: an emoji where there is one, a letter tile for other food without one", () => {
  const tofu = iconFor({ name: "tofu", category: "other" });
  assert.ok(tofu.kind === "tile" && tofu.letter === "T");
  assert.equal(iconFor({ name: "Tempeh", category: "other" }).kind, "tile");
  assert.deepEqual(iconFor({ name: "mango", category: "fruit" }), { kind: "emoji", glyph: "🥭" });
  assert.deepEqual(iconFor({ name: "egg noodles", category: "grain" }), { kind: "emoji", glyph: "🍜" });
  assert.deepEqual(iconFor({ name: "sweet potato", category: "vegetable" }), { kind: "emoji", glyph: "🍠" });
  assert.deepEqual(iconFor({ name: "romanesco", category: "vegetable" }), { kind: "emoji", glyph: "🥬" });
  assert.equal(iconFor({ name: "pomegranate", category: "other" }).kind, "tile");
});

test("short dates", () => {
  assert.equal(formatDay("2026-12-23"), "23 Dec");
  assert.equal(formatDay(null), "no date");
});

test("emoji: by name first, then category", () => {
  assert.equal(emojiFor({ name: "Bananas", category: "fruit" }), "🍌");
  assert.equal(emojiFor({ name: "leftover curry", category: "cooked" }), "🍛");
  assert.equal(emojiFor({ name: "cooked rice", category: "cooked" }), "🍲");
  assert.equal(emojiFor({ name: "red grapes", category: "fruit" }), "🍇");
  assert.equal(emojiFor({ name: "grapefruit", category: "fruit" }), "🍎"); // not a grape
});

test("demo kitchen fills every group and the savings cards", () => {
  let k = 0;
  const items = demoKitchen(data, T, () => `d${++k}`);
  const g = groupItems(items, T);
  assert.ok(g.today.length >= 3 && g.week.length >= 2 && g.later.length >= 2);
  assert.ok(items.some((i) => isStale(i, T)) === false);
  const s = savingsStats(items, T);
  assert.ok(s.week.used >= 4 && s.week.thrown >= 1 && s.rescueRate !== null);
});
