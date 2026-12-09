// Gemini client. SERVER ONLY: the key comes from GEMINI_API_KEY and must never reach the browser.
import { GoogleGenAI } from "@google/genai";

/** "config" = key missing · "busy" = quota or overload · "failed" = anything else. Messages never include the key. */
export class AiError extends Error {
  kind: "config" | "busy" | "failed";
  constructor(kind: "config" | "busy" | "failed", message: string) {
    super(message);
    this.kind = kind;
  }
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

/** One call to Gemini. Returns the raw answer text. */
export async function askGemini(opts: AskOptions): Promise<string> {
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (opts.image) {
    parts.push({ inlineData: { mimeType: opts.image.mimeType, data: Buffer.from(opts.image.data).toString("base64") } });
  }
  parts.push({ text: opts.text });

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
    if (status === 429 || status === 503) throw new AiError("busy", `Gemini busy (${status})`);
    throw new AiError("failed", `Gemini error${status ? ` (${status})` : ""}`);
  }
}
