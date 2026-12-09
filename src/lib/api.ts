// Small helpers shared by the three API routes.
import { AiError } from "./gemini.ts";

export function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

/** Friendly message for the user. The real reason goes to the server log only (never the key, never the photo). */
export function aiErrorResponse(err: unknown): Response {
  if (err instanceof AiError) {
    console.error("[ai]", err.kind, err.message);
    if (err.kind === "busy") return jsonError("Busy right now, try again in a minute.", 503);
    if (err.kind === "config") return jsonError("The app isn't set up yet.", 500);
  } else {
    console.error("[ai] unexpected", err instanceof Error ? err.name : "error");
  }
  return jsonError("Couldn't read that, try again.", 502);
}
