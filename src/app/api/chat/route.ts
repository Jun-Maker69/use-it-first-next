// POST /api/chat: shop check + recipes (BUILD_PLAN 5.3).
// JSON body: { mode: "shop" | "recipe", question, style?, diet?, items }.
// TEMPORARY (until Phase 7): the browser sends its items. In Phase 7 the server loads them from the database,
// so users can't sneak fake items in. Even now, only 4 checked fields per item reach Gemini.
import { aiErrorResponse, jsonError } from "../../../lib/api.ts";
import { buildChatMessage } from "../../../lib/chat.ts";
import { singaporeToday } from "../../../lib/expiry.ts";
import { askGemini } from "../../../lib/gemini.ts";
import { CHAT_SYSTEM } from "../../../lib/prompts.ts";
import { chatBody } from "../../../lib/schemas.ts";

export const maxDuration = 30;

export async function POST(req: Request): Promise<Response> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return jsonError("Please type a question.", 400);
  }
  const body = chatBody.safeParse(raw);
  if (!body.success) return jsonError("Please check your question and try again.", 400);

  try {
    const answer = await askGemini({
      system: CHAT_SYSTEM,
      text: buildChatMessage(body.data, singaporeToday()),
      maxOutputTokens: 600, // 250-word recipes are about 350 tokens
      temperature: 0.4,
    });
    return Response.json({ answer: answer.trim() });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
