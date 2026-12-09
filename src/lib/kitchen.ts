// Everything the screens do to the item list (BUILD_PLAN Phase 6, 4.4, 6.3, 8). Pure: no browser, no network.
import { BOUGHT_CHOICES, type BoughtChoice } from "./bought.ts";
import { addDays, baseDays, daysLeft, estimateExpiry, normalizeName, priceAndWeight } from "./expiry.ts";
import type { Category, Item, ShelfLifeData, Storage } from "./types.ts";

// ---------- Groups on Home ----------

export type Group = "today" | "week" | "later";

/** 7+ days past the date: the app asks "Still have this?" (4.4 #12). */
export function isStale(item: Item, today: string): boolean {
  return item.expires != null && daysLeft(item.expires, today) <= -7;
}

export function groupOf(item: Item, today: string): Group {
  if (item.condition === "overripe" || item.condition === "wilting" || item.condition === "spoiled") return "today";
  if (item.expires == null) return "week";
  const left = daysLeft(item.expires, today);
  if (left <= 1) return "today";
  if (left <= 7) return "week";
  return "later";
}

const byDate = (a: Item, b: Item) => (a.expires ?? "9999-12-31").localeCompare(b.expires ?? "9999-12-31");

/** Food still in the kitchen, in three groups, soonest first. */
export function groupItems(items: Item[], today: string): Record<Group, Item[]> {
  const out: Record<Group, Item[]> = { today: [], week: [], later: [] };
  for (const i of items.filter((x) => x.status === "in_kitchen").sort(byDate)) out[groupOf(i, today)].push(i);
  return out;
}

// ---------- Search (Home search box) ----------

/** Live search: food still in the kitchen whose name matches what was typed ("egg" finds "eggs"). */
export function searchItems(items: Item[], query: string): Item[] {
  const q = normalizeName(query);
  if (!q) return [];
  return items
    .filter((i) => i.status === "in_kitchen" && (normalizeName(i.name).includes(q) || i.name.toLowerCase().includes(query.trim().toLowerCase())))
    .sort(byDate);
}

// ---------- Colours and tags (6.3) ----------

export interface Tag {
  tone: "red" | "orange" | "green" | "grey";
  label: string;
  hint?: string;
}

/** "4 days left", "2 weeks left", "3 months left" */
function timeLeft(left: number): string {
  if (left <= 13) return `${left} days left`;
  if (left < 60) return `${Math.round(left / 7)} weeks left`;
  return `${Math.round(left / 30)} months left`;
}

/** The words on a food's tag. Plain words, so a young child can read them. */
export function itemTag(item: Item, today: string): Tag {
  if (isStale(item, today)) return { tone: "grey", label: "Still have this?" };
  if (item.condition === "spoiled") {
    return {
      tone: "red", label: "Looks bad. Throw away",
      hint: item.category === "bread"
        ? "Throw away the whole loaf – mould spreads before you can see it."
        : "If it smells or looks off, throw it away.",
    };
  }
  if (item.expires == null) return { tone: "grey", label: "No date yet" };
  const left = daysLeft(item.expires, today);
  if (left < 0) {
    return { tone: "red", label: left === -1 ? "Expired yesterday" : `Expired ${-left} days ago`, hint: "Check before using" };
  }
  if (item.condition === "overripe") return { tone: "orange", label: "Very ripe. Use now", hint: "Good for baking or smoothies" };
  if (item.condition === "wilting") return { tone: "orange", label: "Wilting. Use today", hint: "Good for soup or stir-fry" };
  if (left === 0) return { tone: "orange", label: "Expires today" };
  if (left === 1) return { tone: "orange", label: "Expires tomorrow" };
  return { tone: "green", label: timeLeft(left) };
}

export function sourceLabel(item: Item): string {
  return item.expirySource === "label" ? "From label" : item.expirySource === "user" ? "Set by you" : "Estimated";
}

/** "Use by" / "Best before" / "Expires", from the label scan. */
export function labelTypeText(item: Item): string | null {
  if (item.expirySource !== "label") return null;
  return item.labelType === "use_by" ? "Use by" : item.labelType === "best_by" ? "Best before" : item.labelType === "expiry" ? "Expires" : null;
}

/** "2026-12-23" → "23 Dec" */
export function formatDay(iso: string | null): string {
  if (!iso) return "no date";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

// ---------- Pictures (6.2) ----------

const EMOJI: Record<Category, string> = {
  vegetable: "🥬", fruit: "🍎", meat: "🍗", seafood: "🐟", dairy: "🥛", egg: "🥚",
  grain: "🍚", bread: "🍞", sauce: "🫙", snack: "🍪", drink: "🧃", cooked: "🍲", other: "🍽️",
};
// Closest emoji for common foods. Two-word names come first. A food with no good emoji (tofu, tempeh…) gets a letter tile.
const NAME_EMOJI: Array<[string, string]> = [
  ["sweet potato", "🍠"], ["bok choy", "🥬"], ["choy sum", "🥬"], ["bee hoon", "🍜"], ["fish ball", "🍢"], ["ice cream", "🍨"],
  ["orange juice", "🧃"], ["hot dog", "🌭"], ["fried rice", "🍛"], ["bell pepper", "🫑"], ["green bean", "🫘"], ["spring onion", "🧅"],
  ["banana", "🍌"], ["carrot", "🥕"], ["tomato", "🍅"], ["corn", "🌽"], ["chilli", "🌶️"], ["garlic", "🧄"], ["orange", "🍊"],
  ["mandarin", "🍊"], ["grape", "🍇"], ["strawberry", "🍓"], ["blueberry", "🫐"], ["potato", "🥔"], ["mushroom", "🍄"],
  ["broccoli", "🥦"], ["cucumber", "🥒"], ["apple", "🍎"], ["watermelon", "🍉"], ["mango", "🥭"], ["pineapple", "🍍"],
  ["peach", "🍑"], ["pear", "🍐"], ["cherry", "🍒"], ["lemon", "🍋"], ["lime", "🍋"], ["coconut", "🥥"], ["avocado", "🥑"],
  ["kiwi", "🥝"], ["eggplant", "🍆"], ["brinjal", "🍆"], ["onion", "🧅"], ["ginger", "🫚"], ["pea", "🫛"], ["bean", "🫘"],
  ["lettuce", "🥬"], ["cabbage", "🥬"], ["spinach", "🥬"], ["kangkong", "🥬"], ["bayam", "🥬"], ["kailan", "🥬"], ["pumpkin", "🎃"],
  ["olive", "🫒"], ["noodle", "🍜"], ["pasta", "🍝"], ["spaghetti", "🍝"], ["laksa", "🍜"], ["ramen", "🍜"], ["curry", "🍛"],
  ["congee", "🥣"], ["porridge", "🥣"], ["soup", "🍲"], ["pizza", "🍕"], ["burger", "🍔"], ["sandwich", "🥪"], ["cheese", "🧀"],
  ["butter", "🧈"], ["honey", "🍯"], ["yogurt", "🥛"], ["yoghurt", "🥛"], ["toast", "🍞"], ["bagel", "🥯"], ["croissant", "🥐"],
  ["cake", "🍰"], ["cookie", "🍪"], ["biscuit", "🍪"], ["chocolate", "🍫"], ["candy", "🍬"], ["sausage", "🌭"], ["bacon", "🥓"],
  ["ham", "🥓"], ["steak", "🥩"], ["beef", "🥩"], ["pork", "🥩"], ["chicken", "🍗"], ["duck", "🍗"], ["fish", "🐟"],
  ["salmon", "🐟"], ["prawn", "🦐"], ["shrimp", "🦐"], ["crab", "🦀"], ["squid", "🦑"], ["oyster", "🦪"], ["lobster", "🦞"],
  ["salad", "🥗"], ["coffee", "☕"], ["tea", "🍵"], ["juice", "🧃"], ["beer", "🍺"], ["wine", "🍷"],
];

export type FoodIconSpec = { kind: "emoji"; glyph: string } | { kind: "tile"; letter: string; hue: number };

/** What picture a food gets: an emoji, or (for "other" food with no good emoji) a coloured letter tile. */
export function iconFor(item: Pick<Item, "name" | "category">): FoodIconSpec {
  const words = item.name.toLowerCase().split(/[^a-z]+/).filter(Boolean).map(normalizeName); // whole words: "grapefruit" is not "grape"
  const phrase = words.join(" ");
  for (const [key, glyph] of NAME_EMOJI) {
    if (key.includes(" ") ? phrase.includes(key) : words.includes(key)) return { kind: "emoji", glyph };
  }
  if (item.category === "other") {
    const letter = (item.name.trim()[0] ?? "?").toUpperCase();
    return { kind: "tile", letter, hue: [...item.name.toLowerCase()].reduce((n, c) => n + c.charCodeAt(0), 0) % 6 };
  }
  return { kind: "emoji", glyph: EMOJI[item.category] ?? "🍽️" };
}

/** The emoji alone, for places that need plain text. Foods that get a letter tile fall back to a plate. */
export function emojiFor(item: Pick<Item, "name" | "category">): string {
  const i = iconFor(item);
  return i.kind === "emoji" ? i.glyph : "🍽️";
}

// ---------- Changing items ----------

export function markUsed(item: Item, today: string): Item {
  return { ...item, status: "used", resolvedOn: today };
}
export function markThrown(item: Item, today: string): Item {
  return { ...item, status: "thrown", resolvedOn: today };
}
/** Undo: back in the kitchen, savings recalculated from the list. */
export function undoResolve(item: Item): Item {
  return { ...item, status: "in_kitchen", resolvedOn: null };
}

/** After "Used it up" → "Any leftovers?" → Yes (4.4 #4). No price, so savings aren't counted twice. */
export function makeLeftover(data: ShelfLifeData, dish: string, today: string, id: string): Item {
  const days = baseDays(data, "cooked", "cooked", "fridge") ?? 3;
  return {
    id, name: `Leftover ${dish.trim().slice(0, 40)}`, qty: "some", category: "cooked", bought: today,
    storage: "fridge", expires: addDays(today, days), expirySource: "estimated", status: "in_kitchen",
    estPriceSgd: 0, estWeightG: data.categories.cooked.weightG,
  };
}

/** Where a food usually lives: fridge, else pantry, else freezer. */
export function defaultStorage(data: ShelfLifeData, name: string, category: Category): Storage {
  for (const s of ["fridge", "pantry", "freezer"] as const) {
    if (baseDays(data, name, category, s) != null) return s;
  }
  return "fridge";
}

/** "Add by name" and "+ Add item": the app fills storage, date, price and weight. */
export function createItem(
  data: ShelfLifeData,
  o: { id: string; name: string; qty?: string; category: Category; storage?: Storage; bought: string },
): Item {
  const name = o.name.trim().slice(0, 60);
  const storage = o.storage ?? defaultStorage(data, name, o.category);
  const est = estimateExpiry(data, { name, category: o.category, storage, bought: o.bought });
  return {
    id: o.id, name, qty: (o.qty ?? "1").trim().slice(0, 30) || "1", category: o.category, bought: o.bought,
    storage, expires: est.expires, expirySource: est.expirySource, status: "in_kitchen",
    needsCheck: est.needsCheck === "no_date" ? "no_date" : undefined,
    ...priceAndWeight(data, name, o.category),
  };
}

/** Review: the "Bought" choice changed. Estimated dates move with it; label and user dates stay. */
export function applyBoughtChoice(items: Item[], from: BoughtChoice, to: BoughtChoice): Item[] {
  const shift = BOUGHT_CHOICES[from] - BOUGHT_CHOICES[to]; // going from "today" to "week" = 7 days earlier
  if (shift === 0) return items;
  return items.map((i) => ({
    ...i,
    bought: addDays(i.bought, shift),
    expires: i.expires && i.expirySource === "estimated" ? addDays(i.expires, shift) : i.expires,
  }));
}

/** Cook: the 3 soonest foods that are still fine to cook with are pre-ticked. */
export function preTicked(items: Item[], today: string): string[] {
  return items
    .filter((i) => i.status === "in_kitchen" && i.condition !== "spoiled" && i.expires != null && daysLeft(i.expires, today) >= 0)
    .sort(byDate)
    .slice(0, 3)
    .map((i) => i.id);
}

// ---------- Savings cards (Phase 8) ----------

export interface DayTotal { date: string; usd: number; kg: number }
export interface Totals { usd: number; kg: number; used: number; thrown: number }
export interface SavingsStats {
  week: Totals;
  allTime: Totals;
  days: DayTotal[];             // last 7 days, oldest first
  rescueRate: number | null;    // used ÷ (used + thrown) this week, 0–100, null when nothing is resolved yet
}

const empty = (): Totals => ({ usd: 0, kg: 0, used: 0, thrown: 0 });

export function savingsStats(items: Item[], today: string): SavingsStats {
  const week = empty();
  const allTime = empty();
  const days: DayTotal[] = Array.from({ length: 7 }, (_, n) => ({ date: addDays(today, n - 6), usd: 0, kg: 0 }));
  const weekStart = days[0].date;

  for (const i of items) {
    if ((i.status !== "used" && i.status !== "thrown") || !i.resolvedOn) continue;
    const usd = i.estPriceSgd ?? 0;
    const kg = (i.estWeightG ?? 0) / 1000;
    const inWeek = i.resolvedOn >= weekStart && i.resolvedOn <= today;
    for (const t of inWeek ? [allTime, week] : [allTime]) {
      if (i.status === "used") { t.usd += usd; t.kg += kg; t.used += 1; } else t.thrown += 1;
    }
    if (inWeek && i.status === "used") {
      const d = days.find((x) => x.date === i.resolvedOn);
      if (d) { d.usd += usd; d.kg += kg; }
    }
  }
  const resolved = week.used + week.thrown;
  return { week, allTime, days, rescueRate: resolved === 0 ? null : Math.round((week.used / resolved) * 100) };
}

// ---------- Demo kitchen (Me tab) ----------

export function demoKitchen(data: ShelfLifeData, today: string, makeId: () => string): Item[] {
  const rows: Array<[string, string, Category, Storage, number, Partial<Item>?]> = [
    // name, qty, category, storage, days from today, extras
    ["milk", "1 L", "dairy", "fridge", -2],
    ["spinach", "1 bag", "vegetable", "fridge", 0, { condition: "wilting" }],
    ["bananas", "3 pcs", "fruit", "pantry", 0, { condition: "overripe" }],
    ["cooked rice", "2 bowls", "cooked", "fridge", 1],
    ["chicken thigh", "500 g", "meat", "fridge", 2],
    ["tofu", "1 block", "other", "fridge", 4],
    ["tomatoes", "4 pcs", "vegetable", "fridge", 5],
    ["eggs", "10 pcs", "egg", "fridge", 12],
    ["rice", "5 kg", "grain", "pantry", 300],
    ["soy sauce", "500 ml", "sauce", "pantry", 200],
  ];
  const items = rows.map(([name, qty, category, storage, offset, extra]) =>
    ({ ...createItem(data, { id: makeId(), name, qty, category, storage, bought: today }), expires: addDays(today, offset), ...extra }));
  // A few finished foods so the savings cards have something to show.
  const done: Array<[string, string, Category, "used" | "thrown", number]> = [
    ["bread", "1 loaf", "bread", "used", 1], ["bayam", "1 bunch", "vegetable", "used", 2], ["chicken breast", "400 g", "meat", "used", 3],
    ["yogurt", "500 g", "dairy", "thrown", 3], ["apples", "4 pcs", "fruit", "used", 5], ["noodles", "1 pack", "grain", "used", 6],
  ];
  for (const [name, qty, category, status, ago] of done) {
    const base = createItem(data, { id: makeId(), name, qty, category, bought: addDays(today, -ago - 3) });
    items.push({ ...base, status, resolvedOn: addDays(today, -ago) });
  }
  return items;
}
