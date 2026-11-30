import "server-only";
/**
 * Uploaded files: save, list, attach to a message, turn into model input, delete.
 * Rows live in chat_attachments; every query filters on the owner.
 */
import { createHash } from "node:crypto";
import { toFile } from "@anthropic-ai/sdk";
import { anthropic } from "../anthropic";
import { HttpError } from "../auth";
import { q, one } from "../db";
import type { Block } from "../chat/prompt";
import { detectFile, MAX_FILE_BYTES, safeFileName, type FileKind } from "./detect";
import { storage } from "./storage";

const MAX_TEXT_CHARS = 400_000;
/** How many distinct files one person may keep. */
const MAX_FILES_PER_USER = 500;

export interface FileInfo { id: string; name: string; size: number; mime: string; createdAt?: string }

interface Row {
  chat_attachments_id: string; chat_messages_id: string | null; file_name: string; mime_type: string; size_bytes: string;
  storage_provider: string | null; storage_path: string | null; sha256: string | null; file_kind: FileKind | null;
  anthropic_file_id: string | null; extracted_text: string | null; created_on: Date;
}
const COLS = `chat_attachments_id, chat_messages_id, file_name, mime_type, size_bytes, storage_provider, storage_path, sha256, file_kind, anthropic_file_id, extracted_text, created_on`;
const info = (r: Row): FileInfo => ({ id: r.chat_attachments_id, name: r.file_name, size: Number(r.size_bytes), mime: r.mime_type, createdAt: r.created_on.toISOString() });

/** Checks, stores and records an upload. The same content uploaded again by the same person is stored once. */
export async function saveUpload(userId: string, file: File): Promise<FileInfo> {
  if (file.size === 0) throw new HttpError(400, "That file is empty");
  if (file.size > MAX_FILE_BYTES) throw new HttpError(413, `${safeFileName(file.name)} is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = safeFileName(file.name);
  const d = detectFile(bytes, name);
  if (!d) throw new HttpError(415, `${name} is not a supported file. Use PDF, Word (.docx), an image, or a text file.`);

  const sha = createHash("sha256").update(bytes).digest("hex");
  const existing = await one<Row>(`SELECT ${COLS} FROM chat_attachments WHERE users_master_id=$1::bigint AND sha256=$2 AND is_deleted=false AND storage_path IS NOT NULL ORDER BY chat_attachments_id LIMIT 1`, [userId, sha]);
  const count = await one<{ n: string }>(`SELECT count(DISTINCT storage_path) AS n FROM chat_attachments WHERE users_master_id=$1::bigint AND is_deleted=false AND storage_path IS NOT NULL`, [userId]);
  if (!existing && Number(count?.n ?? 0) >= MAX_FILES_PER_USER) throw new HttpError(400, `You have reached the limit of ${MAX_FILES_PER_USER} files. Delete some in My files first.`);

  let text: string | null = existing?.extracted_text ?? null;
  if (!existing) {
    if (d.kind === "docx") {
      const mammoth = await import("mammoth");
      try { text = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value.trim(); }
      catch { throw new HttpError(415, `${name} could not be read as a Word document`); }
    } else if (d.kind === "text") text = new TextDecoder("utf-8").decode(bytes);
    if (text !== null && text.length > MAX_TEXT_CHARS) text = `${text.slice(0, MAX_TEXT_CHARS)}\n[The rest of this file was cut off because it is too long.]`;
  }

  const store = storage();
  const key = existing?.storage_path ?? `users/${userId}/${sha}`;
  if (!existing) await store.put(key, bytes, d.mime);
  // A fresh, unattached row for this upload; it points at the stored object (shared when the content was seen before).
  const r = await one<Row>(
    `INSERT INTO chat_attachments (chat_messages_id, users_master_id, file_name, mime_type, size_bytes, storage_provider, storage_path, sha256, file_kind, anthropic_file_id, extracted_text, created_by, created_on)
     VALUES (NULL,$1::bigint,$2,$3,$4,$5,$6,$7,$8,$9,$10,$1::bigint,now()) RETURNING ${COLS}`,
    [userId, name, d.mime, bytes.length, existing?.storage_provider ?? store.provider, key, sha, d.kind, existing?.anthropic_file_id ?? null, text]);
  return info(r!);
}

/** One entry per stored file (newest use first), for the "My files" picker. */
export async function listLibrary(userId: string): Promise<FileInfo[]> {
  const rows = await q<Row>(`SELECT DISTINCT ON (storage_path) ${COLS} FROM chat_attachments WHERE users_master_id=$1::bigint AND is_deleted=false AND storage_path IS NOT NULL ORDER BY storage_path, chat_attachments_id DESC`, [userId]);
  return rows.sort((a, b) => b.created_on.getTime() - a.created_on.getTime()).map(info);
}

/**
 * Links files to a message (call inside the message's transaction). A file not
 * yet attached anywhere is linked; one already used gets a new row pointing at
 * the same stored object. Returns the row ids that now belong to this message.
 */
export async function attachFiles(userId: string, messageId: string, fileIds: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const id of fileIds) {
    const r = await one<Row>(`SELECT ${COLS} FROM chat_attachments WHERE chat_attachments_id=$1::bigint AND users_master_id=$2::bigint AND is_deleted=false AND storage_path IS NOT NULL`, [id, userId]);
    if (!r) throw new HttpError(400, "One of the attached files is no longer available. Remove it and attach it again.", "file-missing");
    if (r.chat_messages_id === null) {
      await q(`UPDATE chat_attachments SET chat_messages_id=$2::bigint, modified_by=$3::bigint, modified_on=now() WHERE chat_attachments_id=$1::bigint`, [id, messageId, userId]);
      out.push(id);
    } else {
      const c = await one<{ chat_attachments_id: string }>(
        `INSERT INTO chat_attachments (chat_messages_id, users_master_id, file_name, mime_type, size_bytes, storage_provider, storage_path, sha256, file_kind, anthropic_file_id, extracted_text, created_by, created_on)
         SELECT $2::bigint, users_master_id, file_name, mime_type, size_bytes, storage_provider, storage_path, sha256, file_kind, anthropic_file_id, extracted_text, $3::bigint, now()
         FROM chat_attachments WHERE chat_attachments_id=$1::bigint RETURNING chat_attachments_id`, [id, messageId, userId]);
      out.push(c!.chat_attachments_id);
    }
  }
  return out;
}

/** Registers a PDF or image with the Anthropic Files API once and remembers the id on every row of that file. */
async function anthropicFileId(userId: string, r: Row): Promise<string> {
  if (r.anthropic_file_id) return r.anthropic_file_id;
  // Another row of the same file may have been registered since this one was read.
  const known = await one<{ anthropic_file_id: string }>(`SELECT anthropic_file_id FROM chat_attachments WHERE users_master_id=$1::bigint AND storage_path=$2 AND anthropic_file_id IS NOT NULL LIMIT 1`, [userId, r.storage_path]);
  let fileId = known?.anthropic_file_id;
  if (!fileId) {
    const bytes = await storage().get(r.storage_path!);
    const up = await anthropic().files.upload({ file: await toFile(bytes, r.file_name, { type: r.mime_type }) });
    fileId = up.id;
  }
  await q(`UPDATE chat_attachments SET anthropic_file_id=$3 WHERE users_master_id=$1::bigint AND storage_path=$2 AND anthropic_file_id IS NULL`, [userId, r.storage_path, fileId]);
  return fileId;
}

/**
 * The model input for each referenced file, keyed by attachment row id.
 * Files the person has deleted are simply absent; the caller shows a note
 * in their place. File content always enters as a document or image inside
 * a user turn, never as instructions.
 */
export async function resolveFileBlocks(userId: string, ids: string[]): Promise<Map<string, Block>> {
  const out = new Map<string, Block>();
  if (!ids.length) return out;
  const rows = await q<Row>(`SELECT ${COLS} FROM chat_attachments WHERE chat_attachments_id = ANY($1::bigint[]) AND users_master_id=$2::bigint AND is_deleted=false AND storage_path IS NOT NULL`, [ids, userId]);
  for (const r of rows) {
    if (r.file_kind === "image") out.set(r.chat_attachments_id, { type: "image", source: { type: "file", file_id: await anthropicFileId(userId, r) } });
    else if (r.file_kind === "pdf") out.set(r.chat_attachments_id, { type: "document", title: r.file_name, source: { type: "file", file_id: await anthropicFileId(userId, r) } });
    else out.set(r.chat_attachments_id, { type: "document", title: r.file_name, source: { type: "text", media_type: "text/plain", data: r.extracted_text?.trim() || "(this file has no readable text)" } });
  }
  return out;
}

/** Deletes a file everywhere: every message's link to it, the stored object and the Anthropic copy. */
export async function removeFile(userId: string, id: string) {
  const r = await one<Row>(`SELECT ${COLS} FROM chat_attachments WHERE chat_attachments_id=$1::bigint AND users_master_id=$2::bigint AND is_deleted=false`, [id, userId]);
  if (!r) throw new HttpError(404, "File not found");
  if (!r.storage_path) { await q(`UPDATE chat_attachments SET is_deleted=true, modified_by=$2::bigint, modified_on=now() WHERE chat_attachments_id=$1::bigint`, [id, userId]); return; }
  const rows = await q<{ anthropic_file_id: string | null }>(
    `UPDATE chat_attachments SET is_deleted=true, extracted_text=NULL, modified_by=$1::bigint, modified_on=now() WHERE users_master_id=$1::bigint AND storage_path=$2 AND is_deleted=false RETURNING anthropic_file_id`, [userId, r.storage_path]);
  // The database no longer points at the file; remove the bytes. A failure here leaves an orphan object, never a dangling link.
  await storage().remove(r.storage_path).catch((e) => console.error("could not remove stored file", r.storage_path, e));
  const fileId = rows.find((x) => x.anthropic_file_id)?.anthropic_file_id;
  if (fileId) await anthropic().files.delete(fileId).catch((e) => console.error("could not remove Anthropic file", fileId, e));
}
