// Turns the AI's scan answer into app Items (BUILD_PLAN 5.1). Pure: no network, easy to test.
import { estimateExpiry, priceAndWeight, addDays } from "./expiry.ts";
import { isRealDate, type AiScanItem } from "./schemas.ts";
import type { Item, NeedsCheck, ShelfLifeData } from "./types.ts";

/** The "Bought" choice on the Review screen. "2–3 days ago" counts as 3 (a shorter, safer date). */
export const BOUGHT_CHOICES = { today: 0, days: 3, week: 7 } as const;
export type BoughtChoice = keyof typeof BOUGHT_CHOICES;

const whole = (n: number | null): number | null => (n == null || !Number.isFinite(n) ? null : Math.max(0, Math.round(n)));

export function toItems(
  ai: AiScanItem[], data: ShelfLifeData,
  opts: { today: string; bought?: BoughtChoice; makeId?: () => string },
): Item[] {
  const bought = addDays(opts.today, -BOUGHT_CHOICES[opts.bought ?? "today"]);
  const makeId = opts.makeId ?? (() => crypto.randomUUID());

  return ai.map((a) => {
    const name = a.name.trim().slice(0, 60);
    // Only trust a label date that is a real date. A bad one is dropped, it never fails the scan.
    const labelDate = a.printed_expiry && isRealDate(a.printed_expiry) ? a.printed_expiry : null;
    const aiTypical = {
      fridge: whole(a.typical_days.fridge), freezer: whole(a.typical_days.freezer), pantry: whole(a.typical_days.pantry),
    };
    const est = estimateExpiry(data, {
      name, category: a.category, storage: a.suggested_storage, bought,
      condition: a.condition, daysLeftHint: whole(a.days_left_hint), aiTypical, labelDate,
    });

    let needsCheck: NeedsCheck | undefined;
    if (a.condition === "spoiled") needsCheck = "spoiled";
    else if (a.confidence === "low") needsCheck = "low_confidence";
    else if (est.needsCheck === "no_date") needsCheck = "no_date";

    return {
      id: makeId(),
      name,
      qty: a.qty.trim().slice(0, 30),
      category: a.category,
      bought,
      storage: a.suggested_storage,
      expires: est.expires,
      expirySource: est.expirySource,
      status: "in_kitchen",
      condition: a.condition,
      conditionSigns: a.condition_signs?.trim().slice(0, 100) || null,
      printedText: a.printed_text?.trim().slice(0, 40) || null,
      needsCheck,
      ...priceAndWeight(data, name, a.category),
    } satisfies Item;
  });
}
