"use client";
import { Fragment, useEffect, useState, type ReactNode } from "react";

/**
 * The app keeps screens you left alive in the background, so coming back to a step-by-step screen
 * (Snap, Add by name) would show the old state, e.g. last time's Review list. This starts those screens fresh each visit.
 */
export function ResetOnLeave({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  useEffect(() => () => setVisit((n) => n + 1), []);
  return <Fragment key={visit}>{children}</Fragment>;
}
