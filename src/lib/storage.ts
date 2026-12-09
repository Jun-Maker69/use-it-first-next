"use client";
// Where the food list lives (BUILD_PLAN Phase 6 + 7).
//  - With Supabase set up: each phone has a private anonymous account and the food is saved in the database.
//  - Without it, or if the database can't be reached: the food is saved in this browser only (the Phase 6 way).
// The screens use the same hook either way. Changes show at once and are saved in the background.
import { useSyncExternalStore } from "react";
import { ITEM_COLUMNS, dietFromDb, dietToDb, diffItems, itemToRow, rowToItem, type Diet, type ItemRow } from "./db.ts";
import { DIETS } from "./schemas.ts";
import { ensureSession, getSupabase, supabaseConfigured } from "./supabase.ts";
import type { Item } from "./types.ts";

export type { Diet };
export type Mode = "loading" | "local" | "cloud";
export interface KitchenState {
  items: Item[];
  diet: Diet[];
  ready: boolean;
  mode: Mode;
  /** A short message to show the user, e.g. when saving failed. */
  notice: string | null;
}

const LOCAL_KEY = "use-it-first.v1";
const SERVER_STATE: KitchenState = { items: [], diet: [], ready: false, mode: "loading", notice: null };

let state: KitchenState = SERVER_STATE;
let started = false;
let userId: string | null = null;
let queue: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function emit(next: Partial<KitchenState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

// ---------- This browser ----------

function readLocal(): { items: Item[]; diet: Diet[] } {
  try {
    const v = JSON.parse(window.localStorage.getItem(LOCAL_KEY) ?? "null") as { items?: unknown; diet?: unknown } | null;
    const items = Array.isArray(v?.items)
      ? (v!.items as Item[]).filter((i) => !!i && typeof i.id === "string" && typeof i.name === "string" && typeof i.status === "string")
      : [];
    const diet = Array.isArray(v?.diet) ? (v!.diet as string[]).filter((d): d is Diet => (DIETS as readonly string[]).includes(d)) : [];
    return { items, diet };
  } catch {
    return { items: [], diet: [] };
  }
}
function writeLocal(items: Item[], diet: Diet[]) {
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify({ items, diet }));
}

// ---------- The database ----------

async function fetchCloud(): Promise<{ items: Item[]; diet: Diet[] }> {
  const sb = getSupabase();
  const [rows, settings] = await Promise.all([
    sb.from("items").select(ITEM_COLUMNS).order("created_at"),
    sb.from("user_settings").select("diet").maybeSingle(),
  ]);
  if (rows.error) throw new Error(rows.error.message);
  if (settings.error) throw new Error(settings.error.message);
  return { items: (rows.data as unknown as ItemRow[]).map(rowToItem), diet: dietFromDb(settings.data?.diet) };
}

/** Save jobs run one after another, so changes arrive in order. A failed save shows a notice and re-reads the database. */
function enqueue(job: () => Promise<void>) {
  queue = queue
    .then(job)
    .then(() => { if (state.notice?.startsWith("Couldn't save")) emit({ notice: null }); })
    .catch(async (err) => {
      console.error("[storage] save failed:", err instanceof Error ? err.message : "error");
      emit({ notice: "Couldn't save that. Check your internet." });
      try { emit(await fetchCloud()); } catch { /* still offline: keep what is on screen */ }
    });
}

async function start() {
  const local = readLocal();
  if (!supabaseConfigured()) {
    emit({ ...local, ready: true, mode: "local" });
    return;
  }
  try {
    userId = await ensureSession();
    let cloud = await fetchCloud();
    // First time on this phone with a database: move food saved in the browser into the account.
    if (cloud.items.length === 0 && cloud.diet.length === 0 && (local.items.length > 0 || local.diet.length > 0)) {
      const sb = getSupabase();
      if (local.items.length > 0) {
        const { error } = await sb.from("items").upsert(local.items.map(itemToRow));
        if (error) throw new Error(error.message);
      }
      if (local.diet.length > 0) {
        const { error } = await sb.from("user_settings").upsert({ user_id: userId, diet: local.diet.map(dietToDb) });
        if (error) throw new Error(error.message);
      }
      window.localStorage.removeItem(LOCAL_KEY);
      cloud = local;
    }
    emit({ ...cloud, ready: true, mode: "cloud", notice: null });
  } catch (err) {
    console.error("[storage] database unavailable, using this phone only:", err instanceof Error ? err.message : "error");
    emit({ ...local, ready: true, mode: "local", notice: "Saved on this phone only. Couldn't reach the database." });
  }
}

// ---------- Changing things ----------

export function setItems(update: (items: Item[]) => Item[]) {
  const before = state.items;
  const after = update(before);
  if (after === before) return;
  emit({ items: after });
  if (state.mode === "cloud") {
    const { upsert, remove } = diffItems(before, after);
    enqueue(async () => {
      const sb = getSupabase();
      if (upsert.length > 0) {
        const { error } = await sb.from("items").upsert(upsert.map(itemToRow));
        if (error) throw new Error(error.message);
      }
      if (remove.length > 0) {
        const { error } = await sb.from("items").delete().in("id", remove);
        if (error) throw new Error(error.message);
      }
    });
  } else {
    writeLocal(after, state.diet);
  }
}

export function setDiet(diet: Diet[]) {
  emit({ diet });
  if (state.mode === "cloud") {
    enqueue(async () => {
      const { error } = await getSupabase().from("user_settings").upsert({ user_id: userId, diet: diet.map(dietToDb) });
      if (error) throw new Error(error.message);
    });
  } else {
    writeLocal(state.items, diet);
  }
}

export function clearAll() {
  emit({ items: [], diet: [] });
  if (state.mode === "cloud") {
    enqueue(async () => {
      const sb = getSupabase();
      const a = await sb.from("items").delete().eq("user_id", userId!);
      if (a.error) throw new Error(a.error.message);
      const b = await sb.from("user_settings").delete().eq("user_id", userId!);
      if (b.error) throw new Error(b.error.message);
    });
  } else {
    window.localStorage.removeItem(LOCAL_KEY);
  }
}

/** The latest state right now (for code that runs later and must not use an old copy). */
export function getKitchen(): KitchenState {
  return state;
}

/** Resolves when every change made so far has been saved to the database. */
export function flushSaves(): Promise<void> {
  return queue;
}

// ---------- For the screens ----------

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  if (!started) { started = true; void start(); }
  return () => { listeners.delete(cb); };
}

/** The saved kitchen. `ready` is false on the server and until the food has loaded. */
export function useKitchen(): KitchenState {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}
