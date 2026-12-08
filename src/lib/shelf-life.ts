// Loads the two data files for the app. Keys starting with "_" (notes) are dropped.
import foodsJson from "../data/shelf-life.json";
import categoriesJson from "../data/category-defaults.json";
import type { ShelfLifeData } from "./types";

function withoutNotes<T>(obj: Record<string, unknown>): T {
  return Object.fromEntries(Object.entries(obj).filter(([k]) => !k.startsWith("_"))) as T;
}

export const shelfLifeData: ShelfLifeData = {
  foods: withoutNotes(foodsJson),
  categories: withoutNotes(categoriesJson),
};
