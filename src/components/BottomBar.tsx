"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Sheet, btnSoft } from "./Sheet.tsx";

const TABS = [
  { href: "/", label: "Home", icon: "🏠" },
  { href: "/cook", label: "Cook", icon: "🍳" },
  { href: "/me", label: "Me", icon: "👤" },
] as const;

export function BottomBar() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  if (path.startsWith("/snap") || path.startsWith("/add")) return null; // those screens have their own Back button
  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-40 md:top-0 md:bottom-auto md:border-b md:border-zinc-200 md:bg-background/90 md:backdrop-blur md:dark:border-zinc-800">
        <div className="mx-auto flex w-full max-w-md items-center gap-2 px-3 pb-4 pt-2 md:max-w-4xl md:px-6 md:py-3">
          <span className="mr-4 hidden text-lg font-bold md:block">🥬 Use It First</span>
          <div className="flex flex-1 justify-around rounded-full border border-zinc-200 bg-white/95 p-1 shadow-lg backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95 md:max-w-sm md:shadow-none">
            {TABS.map((t) => {
              const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
              return (
                <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
                  className={`flex flex-1 flex-col items-center rounded-full py-1.5 text-xs font-semibold md:flex-row md:justify-center md:gap-2 md:text-sm ${active ? "bg-zinc-200 dark:bg-zinc-700" : "text-zinc-500"}`}>
                  <span className="text-lg leading-none">{t.icon}</span>{t.label}
                </Link>
              );
            })}
          </div>
          <button onClick={() => setOpen(true)} aria-label="Add food"
            className="h-14 w-14 shrink-0 rounded-full bg-emerald-600 text-3xl font-bold text-white shadow-lg active:scale-95 md:ml-auto md:h-11 md:w-auto md:px-5 md:text-sm md:shadow-none">
            <span className="md:hidden">+</span><span className="hidden md:inline">＋ Add food</span>
          </button>
        </div>
      </nav>
      {open && (
        <Sheet title="Add food" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-2">
            <Link href="/snap" onClick={() => setOpen(false)} className={`${btnSoft} text-center`}>📷 Take photo</Link>
            <Link href="/add" onClick={() => setOpen(false)} className={`${btnSoft} text-center`}>✏️ Add by name</Link>
          </div>
        </Sheet>
      )}
    </>
  );
}
