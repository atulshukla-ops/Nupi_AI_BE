/**
 * Static metadata for the seven user types: labels, mascots and accent colours.
 * Colours are expressed as CSS variable names declared in globals.css so that
 * light and dark variants are handled in one place.
 */
import type { ModelId, UserType } from "./types";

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
}

export const USER_TYPES: Record<UserType, UserTypeMeta> = {
  founder: {
    id: "founder",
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

export const USER_TYPE_ORDER: UserType[] = [
  "founder",
  "legal",
  "marketing",
  "sales",
  "hr",
  "qa",
  "finance",
];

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
