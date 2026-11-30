/**
 * Decides what an uploaded file really is from its bytes, not from the name or
 * the content type the browser claims. Pure (see detect.test.ts).
 */
export type FileKind = "pdf" | "image" | "docx" | "text";
export interface Detected { kind: FileKind; mime: string }

export const MAX_FILE_BYTES = 30 * 1024 * 1024; // under the API's 32 MB request limit
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const TEXT_EXT: Record<string, string> = {
  txt: "text/plain", md: "text/markdown", csv: "text/csv", json: "application/json", yaml: "application/x-yaml", yml: "application/x-yaml",
  xml: "application/xml", sql: "application/sql", ts: "text/plain", tsx: "text/plain", js: "text/javascript", py: "text/plain", log: "text/plain",
};

const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);
const ext = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? "").toLowerCase();

/** Returns null for anything the app does not accept. */
export function detectFile(bytes: Uint8Array, name: string): Detected | null {
  if (starts(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { kind: "pdf", mime: "application/pdf" };                    // %PDF-
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: "image", mime: "image/png" };
  if (starts(bytes, [0xff, 0xd8, 0xff])) return { kind: "image", mime: "image/jpeg" };
  if (starts(bytes, [0x47, 0x49, 0x46, 0x38])) return { kind: "image", mime: "image/gif" };                               // GIF8
  if (starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return { kind: "image", mime: "image/webp" }; // RIFF....WEBP
  // A .docx is a zip archive; other zip files are not accepted.
  if (starts(bytes, [0x50, 0x4b, 0x03, 0x04])) return ext(name) === "docx" ? { kind: "docx", mime: DOCX_MIME } : null;

  const mime = TEXT_EXT[ext(name)];
  if (!mime) return null;
  // Text must be valid UTF-8 with no NUL bytes; a renamed binary file is refused.
  if (bytes.subarray(0, 8192).includes(0)) return null;
  try { new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return null; }
  return { kind: "text", mime };
}

/** A file name safe to show to the model and to store: no path, no control characters, no markup brackets. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[\u0000-\u001f\u007f<>"]/g, "").trim().slice(0, 200);
  return clean || "file";
}
