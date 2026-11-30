import "server-only";
/**
 * Request validation. Every route parses its body through one of these
 * schemas; unknown fields are rejected so the browser cannot smuggle extra
 * data into a database write or a model call.
 */
import { z } from "zod";
import { HttpError } from "./auth";

/** Parses the JSON body or throws a 400 that names the first bad field. */
export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "The request body is not valid JSON", "bad-request"); }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const i = r.error.issues[0];
    const where = i.path.length ? `${i.path.join(".")}: ` : "";
    throw new HttpError(400, `Invalid request (${where}${i.message})`, "bad-request");
  }
  return r.data;
}

/** Database ids are bigints that travel as digit strings. */
export const id = z.string().regex(/^\d{1,19}$/, "must be a numeric id");
export function parseId(value: string, what = "id"): string {
  if (!/^\d{1,19}$/.test(value)) throw new HttpError(404, `Unknown ${what}`);
  return value;
}

export const userType = z.enum(["founder", "legal", "marketing", "sales", "hr", "qa", "finance"]);
const modelCode = z.string().min(1).max(100);

// ---------- chat ----------
const attachmentMeta = z.strictObject({ name: z.string().min(1).max(300), size: z.number().int().min(0).max(100 * 1024 * 1024), mime: z.string().max(150) });

/**
 * Interim (until files are stored on the server in Phase 3): the browser still
 * sends file content for the current turn. Only these three shapes pass, with
 * size limits, and nothing else (no cache_control, no URL or file sources).
 */
const B64 = /^[A-Za-z0-9+/]*={0,2}$/;
const attachmentBlock = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("text"), text: z.string().max(400_000) }),
  z.strictObject({ type: z.literal("image"), source: z.strictObject({ type: z.literal("base64"), media_type: z.enum(["image/png", "image/jpeg", "image/gif", "image/webp"]), data: z.string().max(7_000_000).regex(B64, "must be base64") }) }),
  z.strictObject({ type: z.literal("document"), title: z.string().max(300).optional(), source: z.strictObject({ type: z.literal("base64"), media_type: z.literal("application/pdf"), data: z.string().max(28_000_000).regex(B64, "must be base64") }) }),
]);

export const chatSend = z.strictObject({
  chatId: id,
  /** Created by the browser per send; the same id sent twice produces one reply and one charge. */
  requestId: z.uuid(),
  model: modelCode,
  /** The user's own text. The skill template is applied on the server. */
  content: z.string().max(200_000).default(""),
  skillId: id.optional(),
  attachments: z.array(attachmentMeta).max(10).default([]),
  attachmentBlocks: z.array(attachmentBlock).max(11).default([]),
  /** Edit: soft-delete this message and everything after it, then send. */
  replaceFrom: id.optional(),
  /** Regenerate: answer the last user message again; `content` and `skillId` are ignored. */
  regenerate: z.boolean().default(false),
});

export const chatCreate = z.strictObject({ model: modelCode });
export const chatPatch = z.strictObject({ title: z.string().min(1).max(300).optional(), pinned: z.boolean().optional(), model: modelCode.optional() });
export const messagePatch = z.strictObject({ rating: z.enum(["up", "down"]).nullable() });

// ---------- account ----------
export const googleSignIn = z.strictObject({ accessToken: z.string().min(1).max(4096).optional(), credential: z.string().min(1).max(8192).optional(), type: userType.optional() })
  .refine((b) => !!(b.accessToken || b.credential), "Missing Google token");
export const devSignIn = z.strictObject({ email: z.email().max(255), name: z.string().max(200).optional(), type: userType.optional() });
export const signupDetails = z.strictObject({ fullName: z.string().max(200).default(""), jobTitle: z.string().max(150).default(""), phone: z.string().max(50).default(""), reason: z.string().max(500).default("") });
export const mePatch = z.strictObject({ personalInstructions: z.string().max(4000).optional(), tourDone: z.boolean().optional() });

// ---------- admin ----------
const money = z.number().finite().min(0).max(1_000_000);
export const adminUserAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("approve"), value: money.default(0) }),
  z.strictObject({ action: z.literal("reject"), value: z.unknown().optional() }),
  z.strictObject({ action: z.literal("active"), value: z.boolean() }),
  z.strictObject({ action: z.literal("pause"), value: z.boolean() }),
  z.strictObject({ action: z.literal("credit"), value: money }),
  z.strictObject({ action: z.literal("role"), value: z.enum(["member", "subadmin", "admin"]) }),
]);
export const adminSettings = z.strictObject({ monthlyCreditUsd: money.optional(), dailyMessageCap: z.number().finite().min(1).max(100_000).optional() });
export const adminTypePatch = z.object({ systemPrompt: z.string().max(100_000).optional(), defaultModel: modelCode.optional(), monthlyBudgetUsd: money.optional() });
const slug = z.string().min(1).max(100);
const skillFields = { name: z.string().min(1).max(150), slug, description: z.string().max(500), template: z.string().min(1).max(50_000), icon: z.string().max(100), enabled: z.boolean() };
export const skillCreate = z.object({ type: userType, name: skillFields.name, slug: skillFields.slug, description: skillFields.description.optional(), template: skillFields.template, icon: skillFields.icon.optional(), enabled: skillFields.enabled.optional() });
export const skillPatch = z.object(skillFields).partial();
