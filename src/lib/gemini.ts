// Gemini client. SERVER ONLY: the key comes from GEMINI_API_KEY and must never reach the browser.
import { GoogleGenAI } from "@google/genai";

/**
 * "config" = key missing · "busy" = Google is overloaded (HTTP 503) · "limit" = a free-plan limit was reached (HTTP 429;
 * `daily` is true when it is the limit for the whole day) · "failed" = anything else. Messages never include the key.
 */
export type AiErrorKind = "config" | "busy" | "limit" | "failed";
export class AiError extends Error {
  kind: AiErrorKind;
  daily: boolean;
  constructor(kind: AiErrorKind, message: string, daily = false) {
    super(message);
    this.kind = kind;
    this.daily = daily;
  }
}

/** Turns a Gemini HTTP error into an AiError. A 429 whose text names a per-day quota is the daily limit. */
export function classifyGeminiError(status: number | undefined, message: string): AiError {
  if (status === 429) {
    const daily = /per\s?day|daily/i.test(message);
    return new AiError("limit", `Gemini limit reached (429${daily ? ", daily" : ""})`, daily);
  }
  if (status === 503) return new AiError("busy", "Gemini busy (503)");
  return new AiError("failed", `Gemini error${status ? ` (${status})` : ""}`);
}

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new AiError("config", "GEMINI_API_KEY is not set");
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

export interface AskOptions {
  system?: string;
  text: string;
  image?: { mimeType: string; data: Uint8Array };
  /** Gemini responseSchema. When set, the answer is JSON in that shape. */
  schema?: unknown;
  maxOutputTokens: number;
  temperature?: number;
}

/**
 * Tries the main model (twice if Google is "busy"), then one backup model.
 * A 429 "limit" answer is NOT retried, because asking again only wastes free requests: it goes straight to the backup
 * model, which has its own count. Any other error stops straight away.
 */
export async function withFallback<T>(
  models: string[], call: (model: string) => Promise<T>, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<T> {
  const seen: AiError[] = [];
  for (let n = 0; n < models.length; n++) {
    const tries = n === 0 ? 2 : 1;
    for (let attempt = 0; attempt < tries; attempt++) {
      try {
        return await call(models[n]);
      } catch (err) {
        if (!(err instanceof AiError) || (err.kind !== "busy" && err.kind !== "limit")) throw err;
        seen.push(err);
        if (err.kind === "limit") break; // no retry on the same model
        if (attempt + 1 < tries) await sleep(1200);
      }
    }
  }
  if (seen.length > 0 && seen.every((e) => e.kind === "limit")) {
    return Promise.reject(new AiError("limit", "Gemini limit reached on every model", seen.every((e) => e.daily)));
  }
  throw seen.find((e) => e.kind === "busy") ?? seen[seen.length - 1] ?? new AiError("failed", "no model to try");
}

/** The models to try, in order: GEMINI_MODEL, then GEMINI_FALLBACK_MODEL (default: gemini-3.1-flash-lite). */
export function modelList(env: Record<string, string | undefined> = process.env): string[] {
  const main = env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const backup = env.GEMINI_FALLBACK_MODEL ?? "gemini-3.1-flash-lite";
  return backup && backup !== main ? [main, backup] : [main];
}

/** One question to Gemini. Returns the raw answer text. */
export async function askGemini(opts: AskOptions): Promise<string> {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (opts.image) {
    parts.push({ inlineData: { mimeType: opts.image.mimeType, data: Buffer.from(opts.image.data).toString("base64") } });
  }
  parts.push({ text: opts.text });

  return withFallback(modelList(), async (model) => {
    try {
      const res = await getClient().models.generateContent({
        model,
        contents: [{ role: "user", parts }],
        config: {
          systemInstruction: opts.system,
          maxOutputTokens: opts.maxOutputTokens,
          temperature: opts.temperature ?? 0.2,
          ...(opts.schema ? { responseMimeType: "application/json", responseSchema: opts.schema as never } : {}),
        },
      });
      const text = res.text;
      if (!text) throw new AiError("failed", "empty answer");
      return text;
    } catch (err) {
      if (err instanceof AiError) throw err;
      const status = (err as { status?: number }).status;
      throw classifyGeminiError(status, err instanceof Error ? err.message : "");
    }
  });
}
