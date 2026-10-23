"use client";
/**
 * In-memory registry of attached File objects, keyed by attachment id.
 * The persisted store keeps only name/size/mime; the bytes live here for the
 * session so they can be sent to the model. Supabase Storage replaces this.
 */
const files = new Map<string, File>();

// IndexedDB mirror so attachments survive reloads and dev-server restarts.
const DB = "nupi-ai-files", STORE = "files";
function idb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}
async function idbPut(id: string, file: File) {
  const db = await idb(); if (!db) return;
  await new Promise<void>((res) => { const tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).put(file, id); tx.oncomplete = () => res(); tx.onerror = () => res(); });
}
async function idbGet(id: string): Promise<File | undefined> {
  const db = await idb(); if (!db) return undefined;
  return new Promise((res) => { const req = db.transaction(STORE).objectStore(STORE).get(id); req.onsuccess = () => res(req.result as File | undefined); req.onerror = () => res(undefined); });
}

export function registerFile(id: string, file: File) { files.set(id, file); void idbPut(id, file); }
export async function getFile(id: string): Promise<File | undefined> {
  const hit = files.get(id);
  if (hit) return hit;
  const f = await idbGet(id);
  if (f) files.set(id, f);
  return f;
}
/** True if every attachment's bytes are still available. */
export async function allAvailable(ids: string[]) {
  for (const id of ids) if (!(await getFile(id))) return false;
  return true;
}

export const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
const TEXT_LIKE = /^(text\/|application\/(json|xml|javascript|x-yaml|csv|sql))/;

export function isTextLike(mime: string, name: string) {
  return TEXT_LIKE.test(mime) || /\.(md|txt|csv|json|ya?ml|xml|sql|ts|tsx|js|py|log)$/i.test(name);
}

export async function toBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  let bin = "";
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export function isDocx(mime: string, name: string) { return mime === DOCX_MIME || /\.docx$/i.test(name); }

/** Word -> plain text in the browser (mammoth's browser build via the package "browser" field). */
export async function docxToText(file: File): Promise<string> {
  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return value.trim();
}
