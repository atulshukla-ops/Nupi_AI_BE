import "server-only";
/**
 * Request validation. Every route parses its body through one of these
 * schemas; unknown fields are rejected so the browser cannot smuggle extra
 * data into a database write or a model call.
 */
import { z } from "zod";
import { HttpError } from "./errors";
import { assertTrustedOrigin } from "./guard";

/** Parses the JSON body or throws a 400 that names the first bad field. */
export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  await assertTrustedOrigin();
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

/** A team code. Teams are rows in user_type_master, so whether one exists is checked against the database where it is used. */
export const userType = z.string().regex(/^[a-z][a-z0-9-]{1,49}$/, "is not a team");
const teamLook = z.enum(["founder", "legal", "marketing", "sales", "hr", "qa", "finance"]);
const modelCode = z.string().min(1).max(100);

// ---------- chat ----------
export const chatSend = z.strictObject({
  chatId: id,
  /** Created by the browser per send; the same id sent twice produces one reply and one charge. */
  requestId: z.uuid(),
  model: modelCode,
  /** The user's own text. The skill template is applied on the server. */
  content: z.string().max(200_000).default(""),
  skillId: id.optional(),
  /** Up to three skills applied together to one message. Takes the place of skillId when given. */
  skillIds: z.array(id).min(1).max(3).optional(),
  /** Files uploaded through POST /api/files. The server checks they belong to the sender. */
  fileIds: z.array(id).max(10).default([]),
  /** Edit: soft-delete this message and everything after it, then send. */
  replaceFrom: id.optional(),
  /** Regenerate: answer the last user message again; `content` and `skillId` are ignored. */
  regenerate: z.boolean().default(false),
});

export const chatCreate = z.strictObject({ model: modelCode, temporary: z.boolean().optional() });
const memoryCategory = z.enum(["role", "project", "preference", "people", "task", "tool"]);
export const memoryCreate = z.strictObject({ category: memoryCategory, content: z.string().min(1).max(200), pinned: z.boolean().optional() });
export const memoryPatch = z.strictObject({ category: memoryCategory.optional(), content: z.string().min(1).max(200).optional(), pinned: z.boolean().optional() });
export const chatPatch = z.strictObject({ title: z.string().min(1).max(300).optional(), pinned: z.boolean().optional(), model: modelCode.optional() });
export const chatStop = z.strictObject({ messageId: id });
export const messagePatch = z.strictObject({ rating: z.enum(["up", "down"]).nullable() });

// ---------- account ----------
export const googleSignIn = z.strictObject({ accessToken: z.string().min(1).max(4096).optional(), credential: z.string().min(1).max(8192).optional(), type: userType.optional() })
  .refine((b) => !!(b.accessToken || b.credential), "Missing Google token");
export const devSignIn = z.strictObject({ email: z.email().max(255), name: z.string().max(200).optional(), type: userType.optional() });
export const signupDetails = z.strictObject({ fullName: z.string().max(200).default(""), jobTitle: z.string().max(150).default(""), phone: z.string().max(50).default(""), reason: z.string().max(500).default("") });
export const mePatch = z.strictObject({ personalInstructions: z.string().max(4000).optional(), tourDone: z.boolean().optional(), memoryEnabled: z.boolean().optional() });

// ---------- admin ----------
const money = z.number().finite().min(0).max(1_000_000);
export const adminUserAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("approve"), value: money.default(0) }),
  z.strictObject({ action: z.literal("reject"), value: z.unknown().optional() }),
  z.strictObject({ action: z.literal("active"), value: z.boolean() }),
  z.strictObject({ action: z.literal("pause"), value: z.boolean() }),
  z.strictObject({ action: z.literal("credit"), value: money }),
  /** No personal limit at all. Setting an amount with "credit" or "approve" switches it off again. */
  z.strictObject({ action: z.literal("unlimited"), value: z.boolean() }),
  z.strictObject({ action: z.literal("role"), value: z.enum(["member", "subadmin", "admin"]) }),
  /** Move the person to another team. Their earlier spending stays with the team it was spent in. */
  z.strictObject({ action: z.literal("team"), value: userType }),
]);
export const adminSettings = z.strictObject({ monthlyCreditUsd: money.optional(), dailyMessageCap: z.number().finite().min(1).max(100_000).optional() });
const teamWords = { label: z.string().trim().min(2).max(60), plural: z.string().trim().min(2).max(60), who: z.string().trim().max(150), mascot: z.string().trim().min(2).max(40), personality: z.string().trim().max(150), tagline: z.string().trim().max(200), look: teamLook };
export const adminTypePatch = z.object({ systemPrompt: z.string().max(100_000).optional(), defaultModel: modelCode.optional(), monthlyBudgetUsd: money.optional(), budgetUnlimited: z.boolean().optional(), ...z.object(teamWords).partial().shape });
/** A new team. Its budget starts at $0 and its prompt empty; both are set afterwards like any team's. */
export const adminTypeCreate = z.strictObject({ label: teamWords.label, plural: teamWords.plural.optional(), who: teamWords.who.optional(), mascot: teamWords.mascot, personality: teamWords.personality.optional(), tagline: teamWords.tagline.optional(), look: teamLook, defaultModel: modelCode.optional() });
export const adminModelPatch = z.strictObject({ inputPricePer1M: money.optional(), outputPricePer1M: money.optional(), cacheReadPricePer1M: money.optional(), cacheWrite5mPricePer1M: money.optional(), cacheWrite1hPricePer1M: money.optional(), longPromptThreshold: z.number().int().min(1).nullable().optional(), longPromptMultiplier: z.number().min(1).max(100).optional(), founderOnly: z.boolean().optional(), isActive: z.boolean().optional(), compactionTrigger: z.number().int().min(50_000).max(900_000).nullable().optional() });
const slug = z.string().min(1).max(100);
const skillFields = { name: z.string().min(1).max(150), slug, description: z.string().max(500), template: z.string().min(1).max(50_000), icon: z.string().max(100), enabled: z.boolean() };
export const skillCreate = z.object({ type: userType, name: skillFields.name, slug: skillFields.slug, description: skillFields.description.optional(), template: skillFields.template, icon: skillFields.icon.optional(), enabled: skillFields.enabled.optional() });
export const skillPatch = z.object(skillFields).partial();
