"use client";
// Light / dark / follow my phone. The choice is saved on this device only.
// The same logic runs once before the page paints (THEME_SCRIPT in the layout), so there is no white flash.
import { useSyncExternalStore } from "react";

export type ThemePref = "system" | "light" | "dark";
export const THEME_KEY = "use-it-first.theme";

/** Runs in the page head before the first paint. Keep it small and self-contained. */
export const THEME_SCRIPT = `(function(){try{var k="${THEME_KEY}",d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)");function a(){var p=localStorage.getItem(k)||"system";var x=p==="dark"||(p==="system"&&m.matches);d.classList.toggle("dark",x);d.style.colorScheme=x?"dark":"light"}a();m.addEventListener("change",a);window.addEventListener("storage",a)}catch(e){}})();`;

const listeners = new Set<() => void>();

export function getThemePref(): ThemePref {
  const v = window.localStorage.getItem(THEME_KEY);
  return v === "light" || v === "dark" ? v : "system";
}

export function setThemePref(pref: ThemePref) {
  window.localStorage.setItem(THEME_KEY, pref);
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  listeners.forEach((l) => l());
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    getThemePref,
    () => "system" as ThemePref,
  );
}
