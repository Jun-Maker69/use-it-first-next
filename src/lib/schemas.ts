// Shapes for what we ask Gemini to return (responseSchema) and the zod checks for what comes back / goes in.
// Server-side only. Mirrors BUILD_PLAN 2.4, 5.1, 5.2 and 5.3.
import { z } from "zod";
import type { Category } from "./types.ts";

export const CATEGORIES = [
  "vegetable", "fruit", "meat", "seafood", "dairy", "egg",
  "grain", "bread", "sauce", "snack", "drink", "cooked", "other",
] as const satisfies readonly Category[];
export const STORAGES = ["fridge", "freezer", "pantry"] as const;
export const CONDITIONS = ["fresh", "ripe", "overripe", "wilting", "spoiled", "unknown"] as const;
export const LABEL_TYPES = ["use_by", "best_by", "expiry", "unknown"] as const;
export const STYLES = ["Local", "Asian", "Western", "Japanese"] as const;
// Fixed diet choices only (no free text), so nobody can sneak instructions in through settings.
export const DIETS = ["Halal", "Vegetarian", "No pork", "No beef", "No shellfish", "No nuts", "No dairy"] as const;

/** "YYYY-MM-DD" and a real calendar date. */
export function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const isoDate = z.string().refine(isRealDate, "not a real date");

// ---------- /api/scan ----------

const days = { type: "integer", nullable: true };
export const scanResponseSchema = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          qty: { type: "string" },
          category: { type: "string", enum: [...CATEGORIES] },
          printed_text: { type: "string", nullable: true },
          printed_expiry: { type: "string", nullable: true },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
          condition: { type: "string", enum: [...CONDITIONS] },
          condition_signs: { type: "string", nullable: true },
          days_left_hint: days,
          typical_days: {
            type: "object",
            properties: { fridge: days, freezer: days, pantry: days },
            required: ["fridge", "freezer", "pantry"],
          },
          suggested_storage: { type: "string", enum: [...STORAGES] },
        },
        required: [
          "name", "qty", "category", "printed_text", "printed_expiry", "confidence", "condition",
          "condition_signs", "days_left_hint", "typical_days", "suggested_storage",
        ],
      },
    },
  },
  required: ["items"],
};

const nullableNum = z.number().nullable();
export const aiScanItem = z.object({
  name: z.string().min(1),
  qty: z.string(),
  category: z.enum(CATEGORIES),
  printed_text: z.string().nullable(),
  printed_expiry: z.string().nullable(), // checked later: a bad date becomes null, it does not fail the scan
  confidence: z.enum(["high", "medium", "low"]),
  condition: z.enum(CONDITIONS),
  condition_signs: z.string().nullable(),
  days_left_hint: nullableNum,
  typical_days: z.object({ fridge: nullableNum, freezer: nullableNum, pantry: nullableNum }),
  suggested_storage: z.enum(STORAGES),
});
export const aiScanResult = z.object({ items: z.array(aiScanItem).max(60) });
export type AiScanItem = z.infer<typeof aiScanItem>;

// ---------- /api/scan-date ----------

export const dateResponseSchema = {
  type: "object",
  properties: {
    printed_text: { type: "string", nullable: true },
    date: { type: "string", nullable: true },
    alt_date: { type: "string", nullable: true },
    format_unclear: { type: "boolean" },
    label_type: { type: "string", enum: [...LABEL_TYPES] },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
  required: ["printed_text", "date", "alt_date", "format_unclear", "label_type", "confidence"],
};

export const aiDateResult = z.object({
  printed_text: z.string().nullable(),
  date: z.string().nullable(),
  alt_date: z.string().nullable(),
  format_unclear: z.boolean(),
  label_type: z.enum(LABEL_TYPES),
  confidence: z.enum(["high", "medium", "low"]),
});
export type AiDateResult = z.infer<typeof aiDateResult>;

// ---------- /api/chat (request body) ----------

// With a database (Phase 7) the browser sends only item ids (itemIds) and the server loads the foods itself.
// Without one (local mode), the browser sends the items (items); only these 4 checked fields ever reach Gemini.
export const chatItem = z.object({
  name: z.string().trim().min(1).max(60),
  storage: z.enum(STORAGES),
  expires: isoDate.nullable(),
  status: z.enum(["in_kitchen", "used", "thrown"]),
});
export const chatBody = z.object({
  mode: z.enum(["shop", "recipe"]),
  question: z.string().trim().min(1).max(300),
  style: z.enum(STYLES).optional(),
  diet: z.array(z.enum(DIETS)).max(DIETS.length).default([]),
  items: z.array(chatItem).max(200).default([]),
  itemIds: z.array(z.uuid()).max(200).optional(),
  /** Dish names already shown, so "Show more ideas" gives new ones. */
  shown: z.array(z.string().trim().max(60)).max(12).optional(),
});
export type ChatBody = z.infer<typeof chatBody>;

// ---------- /api/chat, recipe mode: 3 dishes as data ----------

const strs = { type: "array", items: { type: "string" } };
export const recipesResponseSchema = {
  type: "object",
  properties: {
    refusal: { type: "string", nullable: true },
    check_labels: { type: "boolean" },
    recipes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          emoji: { type: "string" },
          minutes: { type: "integer" },
          uses: strs,
          ingredients: strs,
          basics: strs,
          steps: strs,
        },
        required: ["name", "emoji", "minutes", "uses", "ingredients", "basics", "steps"],
      },
    },
  },
  required: ["refusal", "check_labels", "recipes"],
};

export const aiRecipes = z.object({
  refusal: z.string().nullable(),
  check_labels: z.boolean(),
  recipes: z.array(z.object({
    name: z.string().min(1),
    emoji: z.string(),
    minutes: z.number(),
    uses: z.array(z.string()),
    ingredients: z.array(z.string()),
    basics: z.array(z.string()),
    steps: z.array(z.string()),
  })).max(8),
});
export type AiRecipes = z.infer<typeof aiRecipes>;
