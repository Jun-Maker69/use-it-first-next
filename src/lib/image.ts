// Checks an uploaded photo before it goes to Gemini (BUILD_PLAN 5.1, 9.2).
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB, under Vercel's 4.5 MB request limit

export type ImageCheck =
  | { ok: true; mimeType: "image/jpeg" | "image/png" | "image/webp"; data: Uint8Array }
  | { ok: false; error: string };

/** Looks at the first bytes of the file, not the name or the type the browser claims. */
export function sniffImageType(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

export async function checkImage(file: unknown): Promise<ImageCheck> {
  if (!(file instanceof Blob)) return { ok: false, error: "Please add a photo." };
  if (file.size === 0) return { ok: false, error: "That photo is empty." };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: "That photo is too big. Try again." };
  const data = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniffImageType(data);
  if (!mimeType) return { ok: false, error: "Please use a JPG, PNG or WebP photo." };
  return { ok: true, mimeType, data };
}
