// Decides what the app does with a close-up date reading (BUILD_PLAN 2.4 "App logic for dates"). Pure.
import { daysLeft } from "./expiry.ts";
import { isRealDate, type AiDateResult } from "./schemas.ts";
import type { LabelType } from "./types.ts";

export type DateScanOutcome =
  | { action: "unreadable"; message: string }                         // [Retake photo] [Pick date]
  | { action: "blurry"; message: string; date: string; labelType: LabelType; printedText: string | null } // [Retake photo] [Use this date]
  | { action: "pick"; message: string; date: string; altDate: string; labelType: LabelType; printedText: string | null } // 2 buttons
  | { action: "use"; date: string; labelType: LabelType; printedText: string | null; tag: "expired" | "use_today" | null };

export function interpretDateScan(r: AiDateResult, today: string): DateScanOutcome {
  const date = r.date && isRealDate(r.date) ? r.date : null;
  const alt = r.alt_date && isRealDate(r.alt_date) ? r.alt_date : null;
  const printedText = r.printed_text?.trim().slice(0, 40) || null;

  if (!date) return { action: "unreadable", message: "Couldn't read it" };
  if (r.confidence === "low") {
    return { action: "blurry", message: "Looks blurry", date, labelType: r.label_type, printedText };
  }
  if (r.format_unclear && alt && alt !== date) {
    return { action: "pick", message: "Which date?", date, altDate: alt, labelType: r.label_type, printedText };
  }
  const left = daysLeft(date, today);
  return {
    action: "use", date, labelType: r.label_type, printedText,
    tag: left < 0 ? "expired" : left <= 1 ? "use_today" : null,
  };
}
