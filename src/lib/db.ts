// Row mapping between app Items and the Supabase tables in supabase/schema.sql (BUILD_PLAN 7.2). Pure: no network.
import { DIETS } from "./schemas.ts";
import type { Category, Condition, ExpirySource, Item, LabelType, NeedsCheck, Status, Storage } from "./types.ts";

export type Diet = (typeof DIETS)[number];

export interface ItemRow {
  id: string;
  name: string;
  qty: string | null;
  category: Category;
  bought: string;
  storage: Storage;
  expires: string | null;
  expiry_source: ExpirySource;
  status: Status;
  opened: string | null;
  resolved_on: string | null;
  condition: Condition | null;
  condition_signs: string | null;
  printed_text: string | null;
  label_type: LabelType | null;
  alt_date: string | null;
  needs_check: NeedsCheck | null;
  est_price_sgd: number | string | null;
  est_weight_g: number | null;
}

export const ITEM_COLUMNS =
  "id,name,qty,category,bought,storage,expires,expiry_source,status,opened,resolved_on,condition,condition_signs,printed_text,label_type,alt_date,needs_check,est_price_sgd,est_weight_g";

/** App item → table row. Text is trimmed to the database limits so a long name can't make a save fail. */
export function itemToRow(i: Item): ItemRow {
  return {
    id: i.id,
    name: i.name.trim().slice(0, 60) || "food",
    qty: i.qty.slice(0, 30),
    category: i.category,
    bought: i.bought,
    storage: i.storage,
    expires: i.expires,
    expiry_source: i.expirySource,
    status: i.status,
    opened: i.opened ?? null,
    resolved_on: i.resolvedOn ?? null,
    condition: i.condition ?? null,
    condition_signs: i.conditionSigns?.slice(0, 100) ?? null,
    printed_text: i.printedText?.slice(0, 40) ?? null,
    label_type: i.labelType ?? null,
    alt_date: i.altDate ?? null,
    needs_check: i.needsCheck ?? null,
    est_price_sgd: i.estPriceSgd ?? null,
    est_weight_g: i.estWeightG ?? null,
  };
}

/** Table row → app item (empty columns become "not set"). */
export function rowToItem(r: ItemRow): Item {
  const item: Item = {
    id: r.id, name: r.name, qty: r.qty ?? "", category: r.category, bought: r.bought, storage: r.storage,
    expires: r.expires, expirySource: r.expiry_source, status: r.status,
  };
  if (r.opened) item.opened = r.opened;
  if (r.resolved_on) item.resolvedOn = r.resolved_on;
  if (r.condition) item.condition = r.condition;
  if (r.condition_signs) item.conditionSigns = r.condition_signs;
  if (r.printed_text) item.printedText = r.printed_text;
  if (r.label_type) item.labelType = r.label_type;
  if (r.alt_date) item.altDate = r.alt_date;
  if (r.needs_check) item.needsCheck = r.needs_check;
  if (r.est_price_sgd != null) item.estPriceSgd = Number(r.est_price_sgd);
  if (r.est_weight_g != null) item.estWeightG = Number(r.est_weight_g);
  return item;
}

/** "No pork" → "no_pork" (the form the database check accepts). */
export const dietToDb = (d: Diet): string => d.toLowerCase().replace(/ /g, "_");
export function dietFromDb(values: string[] | null | undefined): Diet[] {
  const out: Diet[] = [];
  for (const v of values ?? []) {
    const hit = DIETS.find((d) => dietToDb(d) === v);
    if (hit) out.push(hit);
  }
  return out;
}

/** Which items changed between two lists (compared by content), and which ids disappeared. */
export function diffItems(before: Item[], after: Item[]): { upsert: Item[]; remove: string[] } {
  const old = new Map(before.map((i) => [i.id, JSON.stringify(i)]));
  const upsert = after.filter((i) => old.get(i.id) !== JSON.stringify(i));
  const keep = new Set(after.map((i) => i.id));
  return { upsert, remove: before.filter((i) => !keep.has(i.id)).map((i) => i.id) };
}
