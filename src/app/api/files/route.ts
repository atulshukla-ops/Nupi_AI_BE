/**
 * GET  /api/files — the signed-in person's own files, newest first ("My files").
 * POST /api/files — upload one file (multipart form, field "file").
 *
 * The file is checked by its bytes, stored in our storage, and recorded for its
 * owner. Sending it to the model happens later, by id, in POST /api/chat.
 */
import { requireApproved, errorResponse, HttpError } from "@/server/auth";
import { listLibrary, saveUpload } from "@/server/files/service";
import { MAX_FILE_BYTES } from "@/server/files/detect";
import { rateLimit } from "@/server/guard";
export const runtime = "nodejs";

export async function GET() {
  try {
    const me = await requireApproved();
    return Response.json({ files: await listLibrary(me.id) });
  } catch (e) { return errorResponse(e); }
}

export async function POST(req: Request) {
  try {
    const me = await requireApproved();
    rateLimit("upload", me.id);
    // Refuse an oversized body before reading it (multipart adds a little on top of the file itself).
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > MAX_FILE_BYTES + 1024 * 1024) throw new HttpError(413, `Files can be up to ${MAX_FILE_BYTES / 1024 / 1024} MB`);
    let form: FormData;
    try { form = await req.formData(); } catch { throw new HttpError(400, "Expected a file upload", "bad-request"); }
    const file = form.get("file");
    if (!(file instanceof File)) throw new HttpError(400, "Expected a file upload", "bad-request");
    return Response.json({ file: await saveUpload(me.id, file) });
  } catch (e) { return errorResponse(e); }
}
