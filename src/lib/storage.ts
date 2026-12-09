"use client";
// Browser storage for the item list and diet choices (BUILD_PLAN Phase 6; Phase 7 swaps this for Supabase).
// Everything stays on this phone. useSyncExternalStore keeps screens in step and avoids hydration errors.
import { useSyncExternalStore } from "react";
import { DIETS } from "./schemas.ts";
import type { Item } from "./types.ts";

export type Diet = (typeof DIETS)[number];
interface State { items: Item[]; diet: Diet[] }

const KEY = "use-it-first.v1";
const EMPTY: State = { items: [], diet: [] };

let cachedRaw: string | null = null;
let cachedState: State = EMPTY;
const listeners = new Set<() => void>();

function parse(raw: string | null): State {
  if (!raw) return EMPTY;
  try {
    const v = JSON.parse(raw) as Partial<State>;
    const items = Array.isArray(v.items)
      ? v.items.filter((i): i is Item => !!i && typeof i.id === "string" && typeof i.name === "string" && typeof i.status === "string")
      : [];
    const diet = Array.isArray(v.diet) ? v.diet.filter((d): d is Diet => (DIETS as readonly string[]).includes(d)) : [];
    return { items, diet };
  } catch {
    return EMPTY;
  }
}

function getSnapshot(): State {
  const raw = window.localStorage.getItem(KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedState = parse(raw);
  }
  return cachedState;
}
const getServerSnapshot = (): State => EMPTY;

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => { listeners.delete(cb); window.removeEventListener("storage", cb); };
}

function save(next: State) {
  window.localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function setItems(update: (items: Item[]) => Item[]) {
  const s = getSnapshot();
  save({ ...s, items: update(s.items) });
}
export function setDiet(diet: Diet[]) {
  save({ ...getSnapshot(), diet });
}
export function clearAll() {
  window.localStorage.removeItem(KEY);
  cachedRaw = null; cachedState = EMPTY;
  listeners.forEach((l) => l());
}

/** The saved kitchen. `ready` is false on the server and for the first browser paint. */
export function useKitchen(): State & { ready: boolean } {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false);
  return { ...state, ready };
}
