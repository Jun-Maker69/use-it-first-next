"use client";
import type { ReactNode } from "react";

/** A simple bottom sheet. Tap the dark area or × to close. */
export function Sheet({ title, icon, onClose, children }: { title: string; icon?: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
      <div
        role="dialog" aria-label={title}
        className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-8 md:rounded-3xl md:pb-5 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-3 text-lg font-bold">{icon}{title}</h2>
          <button onClick={onClose} aria-label="Close" className="h-9 w-9 rounded-full bg-zinc-100 text-lg dark:bg-zinc-800">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const btn = "rounded-xl px-4 py-3 text-sm font-semibold active:scale-95";
export const btnPrimary = `${btn} bg-emerald-600 text-white`;
export const btnSoft = `${btn} bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100`;
export const card = "rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900";
