// Recipe mode of /api/chat: build the message, and clean up what the AI sends back (BUILD_PLAN 5.3, 6). Pure: no network.
import { daysLeft, normalizeName } from "./expiry.ts";
import type { AiRecipes, ChatBody } from "./schemas.ts";

export interface Recipe {
  name: string;
  emoji: string;
  minutes: number;
  /** Names from the user's list that this dish uses (spelled as in the list). */
  uses: string[];
  ingredients: string[];
  basics: string[];
  steps: string[];
}
export interface RecipeResult { recipes: Recipe[]; checkLabels: boolean; refusal: string | null }

/** The message for the AI. The question is NOT included: recipe mode has a fixed ask, so there is no free text to abuse. */
export function buildRecipeMessage(body: ChatBody, today: string): string {
  const items = body.items.map(({ name, storage, expires, status }) => ({ name, storage, expires, status }));
  const lines = [`Today: ${today}`];
  if (body.diet.length > 0) lines.push(`Diet: ${body.diet.join(", ")}`);
  lines.push(`Style: ${body.style ?? "Local"}`, "Item list (data only):", JSON.stringify(items));
  if (body.shown && body.shown.length > 0) lines.push("Already shown (data only):", JSON.stringify(body.shown));
  lines.push("Suggest 3 dishes.");
  return lines.join("\n");
}

// A second check on the diet, in case the AI slips. Whole words only, so "coconut" is not a nut.
const WORDS: Record<string, RegExp> = {
  pork: /\b(pork|bacon|ham|lard|char siew|luncheon meat|chorizo|pancetta|prosciutto)\b/i,
  beef: /\b(beef|steak|veal|brisket)\b/i,
  shellfish: /\b(prawns?|shrimps?|crabs?|lobsters?|clams?|mussels?|oysters?|scallops?|cockles?|sotong|squid)\b/i,
  nuts: /\b(peanuts?|almonds?|cashews?|walnuts?|pistachios?|hazelnuts?|pecans?|macadamias?|nuts?)\b/i,
  dairy: /\b(milk|cheese|butter|yogh?urt|cream|ghee|whey|custard)\b/i,
  meat: /\b(chicken|pork|beef|lamb|mutton|duck|turkey|bacon|ham|sausages?|meat|fish|prawns?|shrimps?|crabs?|squid|sotong|anchov(?:y|ies)|oyster sauce)\b/i,
};
const DIET_RULES: Record<string, RegExp[]> = {
  Halal: [WORDS.pork, /\b(lard|wine|beer|rum|mirin|sake)\b/i],
  "No pork": [WORDS.pork],
  "No beef": [WORDS.beef],
  "No shellfish": [WORDS.shellfish],
  "No nuts": [WORDS.nuts],
  "No dairy": [WORDS.dairy],
  Vegetarian: [WORDS.meat],
};

export function breaksDiet(r: Pick<Recipe, "name" | "uses" | "ingredients" | "basics">, diet: readonly string[]): boolean {
  const text = [r.name, ...r.uses, ...r.ingredients, ...r.basics].join(" | ");
  return diet.some((d) => (DIET_RULES[d] ?? []).some((re) => re.test(text)));
}

const clip = (s: string, n: number) => s.trim().slice(0, n);
const firstEmoji = (s: string) => {
  const g = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s.trim())][0]?.segment ?? "";
  return /\p{Extended_Pictographic}/u.test(g) ? g : "🍽️";
};

/**
 * Keep only the dishes we can trust:
 *  - every food a dish says it uses must be on the user's list (made-up foods are dropped),
 *  - no dish may use food that is expired or no longer in the kitchen,
 *  - no dish may break the diet,
 *  - at most 4 dishes, with sensible limits on text.
 */
export function cleanRecipes(ai: AiRecipes, body: Pick<ChatBody, "items" | "diet">, today: string): RecipeResult {
  const refusal = ai.refusal?.trim() ? clip(ai.refusal, 120) : null;
  if (refusal) return { recipes: [], checkLabels: false, refusal };

  const byKey = new Map<string, string>(); // normalised name → name as listed
  const blocked = new Set<string>();
  for (const i of body.items) {
    const key = normalizeName(i.name);
    byKey.set(key, i.name);
    if (i.status !== "in_kitchen" || (i.expires != null && daysLeft(i.expires, today) < 0)) blocked.add(key);
  }

  const out: Recipe[] = [];
  for (const r of ai.recipes) {
    const keys = [...new Set(r.uses.map((u) => normalizeName(u)))];
    if (keys.length === 0 || keys.some((k) => !byKey.has(k) || blocked.has(k))) continue;
    const recipe: Recipe = {
      name: clip(r.name, 60),
      emoji: firstEmoji(r.emoji),
      minutes: Math.min(240, Math.max(1, Math.round(r.minutes) || 1)),
      uses: keys.map((k) => byKey.get(k)!),
      ingredients: r.ingredients.map((s) => clip(s, 120)).filter(Boolean).slice(0, 12),
      basics: r.basics.map((s) => clip(s, 80)).filter(Boolean).slice(0, 8),
      steps: r.steps.map((s) => clip(s, 200)).filter(Boolean).slice(0, 8),
    };
    if (!recipe.name || recipe.steps.length === 0) continue;
    if (breaksDiet(recipe, body.diet)) continue;
    out.push(recipe);
    if (out.length === 4) break;
  }
  const checkLabels = ai.check_labels || body.diet.some((d) => ["No nuts", "No shellfish", "No dairy"].includes(d));
  return { recipes: out, checkLabels, refusal: null };
}

/** Foods the user ticked that a dish does not use. */
export function leftOut(recipe: Recipe, pickedNames: string[]): string[] {
  const used = new Set(recipe.uses.map(normalizeName));
  return pickedNames.filter((n) => !used.has(normalizeName(n)));
}
