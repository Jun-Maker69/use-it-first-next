// POST /api/chat: recipes (and shop check, which the app no longer uses) (BUILD_PLAN 5.3, 7.2).
// JSON body: { mode: "shop" | "recipe", question, style?, diet?, items?, itemIds? }.
// A signed-in user: the server loads the foods and diet itself from that user's rows, so nobody can sneak
// fake items in. Local mode: the browser sends its items, and only 4 checked fields per item reach Gemini.
// Phase 9 adds the per-user rate limits.
import { z } from "zod";
import { aiErrorResponse, jsonError } from "../../../lib/api.ts";
import { buildChatMessage } from "../../../lib/chat.ts";
import { dietFromDb } from "../../../lib/db.ts";
import { singaporeToday } from "../../../lib/expiry.ts";
import { askGemini } from "../../../lib/gemini.ts";
import { CHAT_SYSTEM } from "../../../lib/prompts.ts";
import { chatBody, chatItem, type ChatBody } from "../../../lib/schemas.ts";
import { userFromRequest } from "../../../lib/server-supabase.ts";
import { supabaseConfigured } from "../../../lib/supabase.ts";

export const maxDuration = 30;

export async function POST(req: Request): Promise<Response> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return jsonError("Please type a question.", 400);
  }
  const parsed = chatBody.safeParse(raw);
  if (!parsed.success) return jsonError("Please check your question and try again.", 400);
  let body: ChatBody = parsed.data;

  // A signed-in request: load the foods and diet from the user's own rows (the browser's list is ignored).
  // A request with no sign-in (local mode, or the database was unreachable) uses the checked list it sent.
  // A sign-in that doesn't check out is refused.
  const hasToken = (req.headers.get("authorization") ?? "").startsWith("Bearer ");
  if (hasToken && supabaseConfigured()) {
    const user = await userFromRequest(req);
    if (!user) return jsonError("Please reload the page and try again.", 401);

    let q = user.client.from("items").select("name,storage,expires,status").eq("status", "in_kitchen").limit(200);
    if (body.itemIds && body.itemIds.length > 0) q = q.in("id", body.itemIds);
    else if (body.mode === "recipe") return jsonError("Pick some food first.", 400);
    const [itemsRes, settingsRes] = await Promise.all([q, user.client.from("user_settings").select("diet").maybeSingle()]);
    if (itemsRes.error || settingsRes.error) {
      console.error("[chat] database read failed");
      return jsonError("Couldn't read your food, try again.", 502);
    }
    const items = z.array(chatItem).safeParse(itemsRes.data);
    if (!items.success) return jsonError("Couldn't read your food, try again.", 502);
    body = { ...body, items: items.data, diet: dietFromDb(settingsRes.data?.diet) };
  }

  try {
    const answer = await askGemini({
      system: CHAT_SYSTEM,
      text: buildChatMessage(body, singaporeToday()),
      maxOutputTokens: 600, // 250-word recipes are about 350 tokens
      temperature: 0.4,
    });
    return Response.json({ answer: answer.trim() });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
