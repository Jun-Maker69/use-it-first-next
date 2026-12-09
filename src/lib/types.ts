export type Storage = "fridge" | "freezer" | "pantry";
// "used" = "Used it up" button (was "cooked"; renamed so it doesn't clash with the cooked category)
export type Status = "in_kitchen" | "used" | "thrown";
export type ExpirySource = "label" | "estimated" | "user";

// Fixed list (matches prompt 🅑) + "cooked" for leftovers like rice or curry
export type Category =
  | "vegetable" | "fruit" | "meat" | "seafood" | "dairy" | "egg"
  | "grain" | "bread" | "sauce" | "snack" | "drink" | "cooked" | "other";

export type Condition = "fresh" | "ripe" | "overripe" | "wilting" | "spoiled" | "unknown";
export type LabelType = "use_by" | "best_by" | "expiry" | "unknown";
export type NeedsCheck = "date_unclear" | "low_confidence" | "spoiled" | "no_date" | "duplicate";

export interface Item {
  id: string;
  name: string;               // "spinach"
  qty: string;                // "1 bag"
  category: Category;         // "vegetable"
  bought: string;             // "2026-12-08" (Singapore date; user can pick earlier)
  storage: Storage;           // pre-filled from AI suggested_storage
  expires: string | null;     // "2026-12-11"
  expirySource: ExpirySource; // where the date came from
  status: Status;

  // From the photo scan (Phase 2 findings)
  condition?: Condition;          // only judged for fruit + vegetables; others "unknown" unless mouldy
  conditionSigns?: string | null; // "brown spots on peel"
  printedText?: string | null;    // date exactly as printed, e.g. "20 MAY 20"
  labelType?: LabelType;          // from the close-up date scan
  altDate?: string | null;        // second reading when day/month is unclear (US order)

  opened?: string | null;         // date the pack was opened (dairy, sauce, drink)
  resolvedOn?: string | null;     // date it was marked "used" or "thrown" (for the savings cards)

  needsCheck?: NeedsCheck;        // shown as a card on Review
  // Picture = emoji by category (see Phase 6), no photo stored
  estPriceSgd?: number;           // for savings
  estWeightG?: number;            // for savings
}

/** Days a food lasts per storage place. null = not kept there. */
export interface ShelfLifeEntry {
  fridge: number | null;
  freezer: number | null;
  pantry: number | null;
  opened?: number;   // days once opened (dairy, sauce, drink)
  priceSgd: number;
  weightG: number;
}

/** Category defaults: same as an entry, but price and weight are always set. */
export type CategoryDefault = ShelfLifeEntry;

/** AI's typical_days from a scan, or a row of the shelf_life_learned table. */
export interface TypicalDays {
  fridge: number | null;
  freezer: number | null;
  pantry: number | null;
}

/** The two data files, passed in so the logic stays pure and easy to test. */
export interface ShelfLifeData {
  foods: Record<string, ShelfLifeEntry>;
  categories: Record<Category, CategoryDefault>;
}
