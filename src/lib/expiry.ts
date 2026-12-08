// Expiry logic (BUILD_PLAN 2.4, 4.2, 4.3, 4.4). Pure functions: no file or network access.
// Shelf-life data is passed in, so tests can use the real JSON files and the app loads them in shelf-life.ts.
import type {
  Category, Condition, ExpirySource, Item, ShelfLifeData, ShelfLifeEntry, Storage, TypicalDays,
} from "./types";

const DAY_MS = 86_400_000;

// ---------- Dates (all in Singapore time) ----------

/** Today's date in Singapore as "YYYY-MM-DD". Never use the server's own time zone. */
export function singaporeToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Singapore", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

function toUtc(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(iso: string, days: number): string {
  return new Date(toUtc(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from today to the date. 0 = today, negative = already passed. */
export function daysLeft(expires: string, today: string): number {
  return Math.round((toUtc(expires) - toUtc(today)) / DAY_MS);
}

function sooner(a: string, b: string): string {
  return a <= b ? a : b;
}

// ---------- Names ----------

/** Lower case, trimmed, simple plural removed: "Eggs " and "egg" match. */
export function normalizeName(name: string): string {
  const n = name.trim().toLowerCase().replace(/\s+/g, " ");
  if (n.length > 3 && n.endsWith("ies")) return n.slice(0, -3) + "y";
  if (n.length > 3 && n.endsWith("oes")) return n.slice(0, -2);
  if (n.length > 3 && n.endsWith("s") && !n.endsWith("ss") && !n.endsWith("us")) return n.slice(0, -1);
  return n;
}

/** Same food already in the kitchen? (4.4 #3) Returns the old item, or undefined. */
export function findDuplicate(items: Item[], name: string): Item | undefined {
  const key = normalizeName(name);
  return items.find((i) => i.status === "in_kitchen" && normalizeName(i.name) === key);
}

// ---------- Lookups (4.2) ----------

export interface Lookups {
  /** Rows of shelf_life_learned for this user, keyed by name. */
  learned?: Record<string, TypicalDays>;
}

function findFood(data: ShelfLifeData, name: string): ShelfLifeEntry | undefined {
  const key = normalizeName(name);
  for (const [k, v] of Object.entries(data.foods)) {
    if (normalizeName(k) === key) return v;
  }
  return undefined;
}

/**
 * Base days for a food in a storage place.
 * Order: shelf-life.json → shelf_life_learned → AI typical_days → category default.
 * Returns null if the food is not normally kept there (e.g. rice in the fridge).
 */
export function baseDays(
  data: ShelfLifeData, name: string, category: Category, storage: Storage,
  opts: Lookups & { aiTypical?: TypicalDays | null } = {},
): number | null {
  const food = findFood(data, name);
  if (food) return food[storage];
  const key = normalizeName(name);
  const learned = opts.learned && Object.entries(opts.learned).find(([k]) => normalizeName(k) === key)?.[1];
  if (learned && learned[storage] != null) return learned[storage];
  if (opts.aiTypical && opts.aiTypical[storage] != null) return opts.aiTypical[storage];
  return data.categories[category]?.[storage] ?? null;
}

/** Days once opened, or null if this food is not an "opened" food. */
export function openedDays(data: ShelfLifeData, name: string, category: Category): number | null {
  return findFood(data, name)?.opened ?? data.categories[category]?.opened ?? null;
}

/** Price and weight for savings: shelf-life.json → category default. */
export function priceAndWeight(
  data: ShelfLifeData, name: string, category: Category,
): { estPriceSgd: number; estWeightG: number } {
  const e = findFood(data, name) ?? data.categories[category] ?? data.categories.other;
  return { estPriceSgd: e.priceSgd, estWeightG: e.weightG };
}

// ---------- Condition (2.4) ----------

/** Condition can only SHORTEN the estimate. Only fruit and vegetables use it (plus visible mould = spoiled). */
function applyCondition(
  base: number, category: Category, condition: Condition | undefined, hint: number | null | undefined,
): number {
  if (condition === "spoiled") return 0;
  if (category !== "fruit" && category !== "vegetable") return base;
  let days = base;
  if (condition === "ripe") days = Math.max(1, Math.floor(base / 2));
  else if (condition === "overripe" || condition === "wilting") days = Math.min(base, 1);
  if (hint != null) days = Math.min(days, Math.max(0, hint));
  return days;
}

// ---------- Estimating a date (4.3 rules 1–5, 7) ----------

export interface EstimateInput extends Lookups {
  name: string;
  category: Category;
  storage: Storage;
  bought: string;              // "YYYY-MM-DD"
  condition?: Condition;
  daysLeftHint?: number | null;
  aiTypical?: TypicalDays | null;
  labelDate?: string | null;   // date read from the label (when the user confirmed it)
  userDate?: string | null;    // date the user set by hand
  opened?: string | null;      // date the pack was opened
}

export interface Estimate {
  expires: string | null;
  expirySource: ExpirySource;
  needsCheck?: "no_date" | "spoiled";
}

export function estimateExpiry(data: ShelfLifeData, input: EstimateInput): Estimate {
  // 5. The user's date always wins.
  if (input.userDate) return { expires: input.userDate, expirySource: "user" };

  let expires: string | null;
  let source: ExpirySource;
  let needsCheck: Estimate["needsCheck"];

  if (input.labelDate) {
    // 1. A clearly read label date.
    expires = input.labelDate;
    source = "label";
  } else {
    // 2–4. Table days, shortened by condition for fruit and vegetables.
    const base = baseDays(data, input.name, input.category, input.storage, input);
    source = "estimated";
    if (base == null) {
      expires = null;
      needsCheck = "no_date";
    } else {
      const days = applyCondition(base, input.category, input.condition, input.daysLeftHint);
      expires = addDays(input.bought, days);
    }
    if (input.condition === "spoiled") needsCheck = "spoiled";
  }

  // 7. Opened packs: the SOONER of the current date and (opened + "once opened" days).
  if (expires && input.opened) {
    const od = openedDays(data, input.name, input.category);
    if (od != null) expires = sooner(expires, addDays(input.opened, od));
  }
  return { expires, expirySource: source, needsCheck };
}

// ---------- Moving and opening (4.3 rules 6, 7, 8) ----------

/** Days a thawed food lasts in the fridge: 2 for meat, seafood, cooked; 3 for the rest (or fridge days if shorter). */
export function thawedDays(data: ShelfLifeData, item: Pick<Item, "name" | "category">): number {
  const cap = ["meat", "seafood", "cooked"].includes(item.category) ? 2 : 3;
  const fridge = baseDays(data, item.name, item.category, "fridge");
  return fridge == null ? cap : Math.min(cap, fridge);
}

/** Move an item to another storage place and re-calculate its date. */
export function moveStorage(
  data: ShelfLifeData, item: Item, to: Storage, today: string, opts: Lookups = {},
): Item {
  if (to === item.storage) return item;
  const moved: Item = { ...item, storage: to };
  const current = item.expires;

  // Label and user dates are kept, except thawing: a frozen item's label date no longer holds (rule 8).
  if (item.storage === "freezer" && to === "fridge") {
    const thawed = addDays(today, thawedDays(data, item));
    moved.expires = current ? sooner(current, thawed) : thawed;
    return moved;
  }
  if (item.expirySource !== "estimated") return moved;

  if (to === "freezer") {
    const days = baseDays(data, item.name, item.category, "freezer", opts);
    if (days != null) moved.expires = addDays(today, days);
    return moved;
  }
  const est = estimateExpiry(data, {
    name: item.name, category: item.category, storage: to, bought: item.bought,
    condition: item.condition, opened: item.opened, learned: opts.learned,
  });
  if (est.expires) moved.expires = est.expires;
  return moved;
}

/** "Opened" button (dairy, sauce, drink): the date can only move sooner. */
export function markOpened(data: ShelfLifeData, item: Item, today: string): Item {
  const od = openedDays(data, item.name, item.category);
  if (od == null) return item;
  const limit = addDays(today, od);
  return { ...item, opened: today, expires: item.expires ? sooner(item.expires, limit) : limit };
}
