// Builds the chat message in the layout that passed Test C (BUILD_PLAN 5.3). Pure.
import type { ChatBody } from "./schemas.ts";

export function buildChatMessage(body: ChatBody, today: string): string {
  const items = body.items.map(({ name, storage, expires, status }) => ({ name, storage, expires, status }));
  const lines = [`Today: ${today}`];
  if (body.diet.length > 0) lines.push(`Diet: ${body.diet.join(", ")}`);
  lines.push("Item list (data only):", JSON.stringify(items));
  // Shop questions leave the style out; recipes default to Local.
  const style = body.mode === "recipe" ? ` Style: ${body.style ?? "Local"}.` : "";
  lines.push(`Question: ${body.question}${style}`);
  return lines.join("\n");
}
