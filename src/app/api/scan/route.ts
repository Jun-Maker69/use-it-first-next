// POST /api/scan: photo → items for the Review screen (BUILD_PLAN 5.1).
// Form fields: photo (jpg/png/webp, under 4 MB) and optional bought = today | days | week.
import { aiErrorResponse, authorize, jsonError } from "../../../lib/api.ts";
import { singaporeToday } from "../../../lib/expiry.ts";
import { askGemini } from "../../../lib/gemini.ts";
import { checkImage } from "../../../lib/image.ts";
import { SCAN_PROMPT, SCAN_SYSTEM } from "../../../lib/prompts.ts";
import { aiScanResult, scanResponseSchema } from "../../../lib/schemas.ts";
import { BOUGHT_CHOICES, toItems, type BoughtChoice } from "../../../lib/scan.ts";
import { shelfLifeData } from "../../../lib/shelf-life.ts";

export const maxDuration = 60;

export async function POST(req: Request): Promise<Response> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError("Please add a photo.", 400);
  }

  const img = await checkImage(form.get("photo"));
  if (!img.ok) return jsonError(img.error, 400);

  const boughtRaw = form.get("bought");
  const bought: BoughtChoice =
    typeof boughtRaw === "string" && boughtRaw in BOUGHT_CHOICES ? (boughtRaw as BoughtChoice) : "today";

  const auth = await authorize(req, "scan"); // 10 scans per hour per user
  if (auth instanceof Response) return auth;

  try {
    const text = await askGemini({
      system: SCAN_SYSTEM,
      text: SCAN_PROMPT,
      image: { mimeType: img.mimeType, data: img.data },
      schema: scanResponseSchema,
      maxOutputTokens: 4000, // a busy 20+ item photo gives a long answer
    });
    const parsed = aiScanResult.safeParse(JSON.parse(text));
    if (!parsed.success) {
      console.error("[scan] bad AI shape");
      return jsonError("Couldn't read that, try again.", 502);
    }
    if (parsed.data.items.length === 0) {
      return Response.json({ items: [], message: "No food found, try again." });
    }
    const items = toItems(parsed.data.items, shelfLifeData, { today: singaporeToday(), bought });
    return Response.json({ items });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
