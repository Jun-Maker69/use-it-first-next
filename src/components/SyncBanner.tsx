"use client";
import { useKitchen } from "../lib/storage.ts";

/** Shows a short message when food couldn't be saved to the database. */
export function SyncBanner() {
  const { notice } = useKitchen();
  if (!notice) return null;
  return (
    <div role="status" className="mb-3 rounded-xl bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
      {notice}
    </div>
  );
}
