// POST /api/chat: recipes as 3 dishes of data, and a text shop check the app no longer uses (BUILD_PLAN 5.3, 7.2).
// JSON body: { mode: "shop" | "recipe", question, style?, diet?, items?, itemIds? }.
// A signed-in user: the server loads the foods and diet itself from that user's rows, so nobody can sneak
// fake items in. Local mode: the browser sends its items, and only 4 checked fields per item reach Gemini.
import { z } from "zod";
import { aiErrorResponse, authorize, jsonError } from "../../../lib/api.ts";
import { buildChatMessage } from "../../../lib/chat.ts";
import { dietFromDb } from "../../../lib/db.ts";
import { singaporeToday } from "../../../lib/expiry.ts";
import { askGemini } from "../../../lib/gemini.ts";
import { CHAT_SYSTEM, RECIPES_SYSTEM } from "../../../lib/prompts.ts";
import { buildRecipeMessage, cleanRecipes } from "../../../lib/recipes.ts";
import { aiRecipes, chatBody, chatItem, recipesResponseSchema, type ChatBody } from "../../../lib/schemas.ts";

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

  // With a database: the request must be signed in, and the foods and diet come from that user's own rows
  // (the browser's list is ignored), so nobody can sneak fake items in. 30 chats per hour per user.
  // Without one (local run with your own key): the browser's checked list is used, with no limit.
  const auth = await authorize(req, "chat");
  if (auth instanceof Response) return auth;
  if (auth.user) {
    const user = auth.user;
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

  // Recipe mode: 3 dishes as data. The question is not sent to the AI (recipe mode has a fixed ask).
  if (body.mode === "recipe") {
    try {
      const raw = await askGemini({
        system: RECIPES_SYSTEM,
        text: buildRecipeMessage(body, singaporeToday()),
        schema: recipesResponseSchema,
        maxOutputTokens: 2000, // 3 dishes with steps
        temperature: 0.6,
      });
      const parsed = aiRecipes.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        console.error("[chat] bad recipe shape");
        return jsonError("Couldn't get recipes, try again.", 502);
      }
      return Response.json(cleanRecipes(parsed.data, body, singaporeToday()));
    } catch (err) {
      return aiErrorResponse(err);
    }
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
