/**
 * Teams ("user types"): labels, mascots and accent colours.
 *
 * Seven teams are built in, each with its own mascot artwork and colour. An
 * admin can rename them and add or remove teams; a team added later borrows
 * the artwork and colour of one of the seven (its "look"). The live list comes
 * from the server and is put here by registerTeams(), so USER_TYPES and
 * USER_TYPE_ORDER always describe the teams that exist now.
 * Colours are CSS variable names declared in globals.css so that light and
 * dark variants are handled in one place.
 */
import type { ModelId, TeamLook, UserType } from "./types";

export interface UserTypeMeta {
  id: UserType;
  label: string;
  /** Plural label used on admin tabs. */
  plural: string;
  who: string;
  mascot: string;
  mascotDescription: string;
  personality: string;
  /** One-line tagline shown on team cards. */
  tagline: string;
  accentName: string;
  defaultModel: ModelId;
  /** CSS custom property holding this type's accent colour. */
  cssVar: string;
  /** Which built-in artwork and colour the team uses. */
  look: TeamLook;
}

/** The seven built-in teams. Their ids double as the names of the seven looks. */
export const BUILTIN_TYPES: Record<TeamLook, UserTypeMeta> = {
  founder: {
    id: "founder",
    look: "founder",
    label: "Founder",
    plural: "Founders",
    who: "Founders and leadership",
    mascot: "Orbit",
    mascotDescription: "a friendly astronaut robot with a tablet and a thumbs up",
    personality: "Calm, far-sighted",
    tagline: "Guiding the bigger picture.",
    accentName: "Lavender",
    defaultModel: "claude-fable-5-1",
    cssVar: "--type-founder",
  },
  legal: {
    id: "legal",
    look: "legal",
    label: "Legal",
    plural: "Legal",
    who: "Legal team",
    mascot: "Clause",
    mascotDescription: "a wise green owl with glasses, a law book and scales",
    personality: "Careful, unhurried",
    tagline: "Keeping things fair and right.",
    accentName: "Forest green",
    defaultModel: "claude-opus-5-5",
    cssVar: "--type-legal",
  },
  marketing: {
    id: "marketing",
    look: "marketing",
    label: "Marketing",
    plural: "Marketing",
    who: "Marketing team",
    mascot: "Spark",
    mascotDescription: "an energetic fox with a megaphone",
    personality: "Energetic, bright",
    tagline: "Turning ideas into impact.",
    accentName: "Coral orange",
    defaultModel: "claude-sonnet-5-5",
    cssVar: "--type-marketing",
  },
  sales: {
    id: "sales",
    look: "sales",
    label: "Sales",
    plural: "Sales",
    who: "Sales team",
    mascot: "Dash",
    mascotDescription: "a cheerful cheetah in a blazer with a tablet",
    personality: "Warm, quick",
    tagline: "More conversations. More wins.",
    accentName: "Golden amber",
    defaultModel: "claude-sonnet-5-5",
    cssVar: "--type-sales",
  },
  hr: {
    id: "hr",
    look: "hr",
    label: "HR",
    plural: "HR",
    who: "HR team",
    mascot: "Haven",
    mascotDescription: "a kind blue bird with glasses and a clipboard",
    personality: "Kind, steady",
    tagline: "People. Culture. Growth.",
    accentName: "Sky blue",
    defaultModel: "claude-sonnet-5-5",
    cssVar: "--type-hr",
  },
  qa: {
    id: "qa",
    look: "qa",
    label: "QA",
    plural: "QA",
    who: "QA / testing team",
    mascot: "Pixel",
    mascotDescription: "a curious purple robot with a magnifying glass",
    personality: "Curious, meticulous",
    tagline: "Spotting what others might miss.",
    accentName: "Violet",
    defaultModel: "claude-sonnet-5-5",
    cssVar: "--type-qa",
  },
  finance: {
    id: "finance",
    look: "finance",
    label: "Finance",
    plural: "Finance",
    who: "Finance / accounts team",
    mascot: "Ledger",
    mascotDescription: "a precise penguin with a calculator and a rising chart",
    personality: "Exact, dependable",
    tagline: "Numbers today. Opportunities tomorrow.",
    accentName: "Teal",
    defaultModel: "claude-opus-5-5",
    cssVar: "--type-finance",
  },
};

/** The seven looks, in their usual order. */
export const LOOKS: TeamLook[] = ["founder", "legal", "marketing", "sales", "hr", "qa", "finance"];
export const isLook = (v: unknown): v is TeamLook => typeof v === "string" && (LOOKS as string[]).includes(v);

const registry: Record<string, UserTypeMeta> = { ...BUILTIN_TYPES };
/** A team this browser has not been told about (removed a moment ago, say): shown plainly instead of crashing. */
const unknownTeam = (id: string): UserTypeMeta => ({ ...BUILTIN_TYPES.qa, id, label: id, plural: id, who: "", tagline: "" });

/** Every team that exists now, by id. Reading an id that is not registered gives a plain stand-in, never undefined. */
export const USER_TYPES: Record<UserType, UserTypeMeta> = new Proxy(registry, {
  get: (t, k) => (typeof k !== "string" ? undefined : k in t ? t[k] : /^[a-z][a-z0-9-]*$/.test(k) ? unknownTeam(k) : undefined),
});
/** Team ids in display order. Updated in place by registerTeams(). */
export const USER_TYPE_ORDER: UserType[] = [...LOOKS];
export const hasTeam = (id: string | null | undefined): id is UserType => !!id && Object.prototype.hasOwnProperty.call(registry, id);
/** The built-in artwork and colour a team uses. */
export const lookOf = (type: UserType): TeamLook => USER_TYPES[type].look;

/** What the server sends about a team's name and look (part of TypeSettings). */
export interface TeamDetails { label?: string; plural?: string; who?: string; mascot?: string; personality?: string; tagline?: string; look?: TeamLook; defaultModel?: ModelId }

/** Fills in a team's details from the built-in team it looks like, for anything the server left blank. */
export function teamMeta(id: UserType, d: TeamDetails): UserTypeMeta {
  const look = isLook(d.look) ? d.look : isLook(id) ? id : "qa";
  const base = BUILTIN_TYPES[look];
  const own = id === look; // a built-in team falls back to its own wording; an added team only borrows the artwork
  const label = d.label || (own ? base.label : id);
  return {
    id, look, label,
    plural: d.plural || (own ? base.plural : label),
    who: d.who || (own ? base.who : `${label} team`),
    mascot: d.mascot || base.mascot,
    mascotDescription: base.mascotDescription,
    personality: d.personality || base.personality,
    tagline: d.tagline || (own ? base.tagline : ""),
    accentName: base.accentName,
    defaultModel: d.defaultModel ?? base.defaultModel,
    cssVar: base.cssVar,
  };
}

/** Replaces the list of teams with what the server sent (keys in display order). */
export function registerTeams(teams: Record<string, TeamDetails>): void {
  const ids = Object.keys(teams);
  if (!ids.length) return;
  for (const k of Object.keys(registry)) if (!(k in teams)) delete registry[k];
  for (const id of ids) registry[id] = teamMeta(id, teams[id]);
  USER_TYPE_ORDER.splice(0, USER_TYPE_ORDER.length, ...ids);
}

export interface ModelMeta {
  label: string;
  short: string;
  tier: string;
  blurb: string;
  /** 1–3 dots shown in the switcher. */
  speed: 1 | 2 | 3;
  quality: 1 | 2 | 3;
  cost: 1 | 2 | 3;
  inPer1M: number;
  outPer1M: number;
}

export const MODELS: Record<ModelId, ModelMeta> = {
  // List prices (USD per 1M tokens) used to turn reported token counts into spend.
  "claude-fable-5-1": { label: "Fable 5.1", short: "Fable 5.1", tier: "Most capable", blurb: "Deepest reasoning for contracts, strategy and anything high-stakes.", speed: 1, quality: 3, cost: 3, inPer1M: 10, outPer1M: 50 },
  "claude-opus-5-5": { label: "Opus 5.5", short: "Opus 5.5", tier: "Expert", blurb: "Strong, thorough answers for complex multi-step work.", speed: 2, quality: 3, cost: 3, inPer1M: 4, outPer1M: 20 },
  "claude-sonnet-5-5": { label: "Sonnet 5.5", short: "Sonnet 5.5", tier: "Everyday", blurb: "Fast and sharp for drafting, summaries and daily questions.", speed: 3, quality: 2, cost: 2, inPer1M: 2, outPer1M: 10 },
  "claude-haiku-5-5": { label: "Haiku 5.5", short: "Haiku 5.5", tier: "Fastest", blurb: "Near-instant replies for quick rewrites and lookups.", speed: 3, quality: 1, cost: 1, inPer1M: 0.1, outPer1M: 0.5 },
};
/**
 * Cache prices and the long-prompt price step per model (USD per 1M tokens),
 * from Anthropic's pricing page, checked 30 Nov 2026. Seeded into
 * ai_model_master; the server always bills from the database row.
 */
export const MODEL_CACHE_PRICES: Record<ModelId, { cacheRead: number; cacheWrite5m: number; cacheWrite1h: number; longPromptThreshold: number | null; longPromptMultiplier: number }> = {
  "claude-fable-5-1": { cacheRead: 0.25, cacheWrite5m: 12.5, cacheWrite1h: 20, longPromptThreshold: null, longPromptMultiplier: 1 },
  "claude-opus-5-5": { cacheRead: 0.2, cacheWrite5m: 5, cacheWrite1h: 8, longPromptThreshold: null, longPromptMultiplier: 1 },
  "claude-sonnet-5-5": { cacheRead: 0.1, cacheWrite5m: 2.5, cacheWrite1h: 4, longPromptThreshold: null, longPromptMultiplier: 1 },
  // Haiku 5.5 costs five times more on every token once the prompt passes 100,000 tokens.
  "claude-haiku-5-5": { cacheRead: 0.01, cacheWrite5m: 0.125, cacheWrite1h: 0.2, longPromptThreshold: 100_000, longPromptMultiplier: 5 },
};
export const MODEL_ORDER: ModelId[] = ["claude-fable-5-1", "claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"];

/** Models a user may pick. Fable is reserved for Founders; this is enforced, never advertised. */
export function modelsFor(type: UserType): ModelId[] {
  return type === "founder" ? MODEL_ORDER : MODEL_ORDER.filter((m) => m !== "claude-fable-5-1");
}

export const COMPANY = {
  name: "NUPI",
  product: "NUPI AI",
  allowedDomain: "nupipay.com",
  monthlyCreditUsd: 200,
  dailyMessageCap: 150,
};

/** Returns an inline style object that sets `--type` to the given type's accent. */
export function typeStyle(type: UserType): React.CSSProperties {
  return { ["--type" as string]: `var(${USER_TYPES[type].cssVar})` };
}
