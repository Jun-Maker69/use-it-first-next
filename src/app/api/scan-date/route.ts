// POST /api/scan-date: close-up of a label → date (BUILD_PLAN 5.2).
// Form field: photo (jpg/png/webp, under 4 MB).
import { aiErrorResponse, authorize, jsonError } from "../../../lib/api.ts";
import { interpretDateScan } from "../../../lib/date-scan.ts";
import { singaporeToday } from "../../../lib/expiry.ts";
import { askGemini } from "../../../lib/gemini.ts";
import { checkImage } from "../../../lib/image.ts";
import { DATE_PROMPT } from "../../../lib/prompts.ts";
import { aiDateResult, dateResponseSchema } from "../../../lib/schemas.ts";

export const maxDuration = 30;

export async function POST(req: Request): Promise<Response> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError("Please add a photo.", 400);
  }

  const img = await checkImage(form.get("photo"));
  if (!img.ok) return jsonError(img.error, 400);

  const auth = await authorize(req, "scan_date"); // 30 label scans per hour per user
  if (auth instanceof Response) return auth;

  try {
    const text = await askGemini({
      text: DATE_PROMPT, // no system instruction for the date prompt
      image: { mimeType: img.mimeType, data: img.data },
      schema: dateResponseSchema,
      maxOutputTokens: 400,
    });
    const parsed = aiDateResult.safeParse(JSON.parse(text));
    if (!parsed.success) {
      console.error("[scan-date] bad AI shape");
      return jsonError("Couldn't read that, try again.", 502);
    }
    return Response.json(interpretDateScan(parsed.data, singaporeToday()));
  } catch (err) {
    return aiErrorResponse(err);
  }
}
