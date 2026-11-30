import "server-only";
/** The model catalogue: which models exist, who may use them and what they cost. */
import { q } from "./db";

export interface ModelInfo {
  id: string; code: string; name: string; founderOnly: boolean; isActive: boolean;
  /** USD per 1M tokens. */
  inputPricePer1M: number; outputPricePer1M: number; cacheReadPricePer1M: number; cacheWrite5mPricePer1M: number; cacheWrite1hPricePer1M: number;
  longPromptThreshold: number | null; longPromptMultiplier: number;
  /** Prompt tokens at which older turns are summarised. null = off. */
  compactionTrigger: number | null;
}

export async function listModels(): Promise<ModelInfo[]> {
  const rows = await q<{ ai_model_master_id: string; model_code: string; display_name: string | null; model_name: string; founder_only: boolean; is_active: boolean; input_price_per_1m: string; output_price_per_1m: string; cache_read_price_per_1m: string; cache_write_5m_price_per_1m: string; cache_write_1h_price_per_1m: string; long_prompt_threshold: number | null; long_prompt_multiplier: string; compaction_trigger: number | null }>(
    `SELECT ai_model_master_id, model_code, display_name, model_name, founder_only, is_active, input_price_per_1m, output_price_per_1m, cache_read_price_per_1m, cache_write_5m_price_per_1m, cache_write_1h_price_per_1m, long_prompt_threshold, long_prompt_multiplier, compaction_trigger
     FROM ai_model_master WHERE is_deleted=false AND model_code IS NOT NULL ORDER BY sort_order, ai_model_master_id`);
  return rows.map((r) => ({
    id: r.ai_model_master_id, code: r.model_code, name: r.display_name ?? r.model_name, founderOnly: r.founder_only, isActive: r.is_active,
    inputPricePer1M: Number(r.input_price_per_1m), outputPricePer1M: Number(r.output_price_per_1m), cacheReadPricePer1M: Number(r.cache_read_price_per_1m),
    cacheWrite5mPricePer1M: Number(r.cache_write_5m_price_per_1m), cacheWrite1hPricePer1M: Number(r.cache_write_1h_price_per_1m),
    longPromptThreshold: r.long_prompt_threshold, longPromptMultiplier: Number(r.long_prompt_multiplier), compactionTrigger: r.compaction_trigger,
  }));
}

export interface ModelPatch {
  inputPricePer1M?: number; outputPricePer1M?: number; cacheReadPricePer1M?: number; cacheWrite5mPricePer1M?: number; cacheWrite1hPricePer1M?: number;
  longPromptThreshold?: number | null; longPromptMultiplier?: number; founderOnly?: boolean; isActive?: boolean;
  compactionTrigger?: number | null;
}

export async function updateModel(code: string, p: ModelPatch, by: string) {
  // long_prompt_threshold can be set to NULL on purpose, so "not sent" is passed separately.
  await q(`UPDATE ai_model_master SET
      input_price_per_1m=COALESCE($2,input_price_per_1m), output_price_per_1m=COALESCE($3,output_price_per_1m),
      cache_read_price_per_1m=COALESCE($4,cache_read_price_per_1m), cache_write_5m_price_per_1m=COALESCE($5,cache_write_5m_price_per_1m), cache_write_1h_price_per_1m=COALESCE($6,cache_write_1h_price_per_1m),
      long_prompt_threshold=CASE WHEN $7::boolean THEN $8::int ELSE long_prompt_threshold END, long_prompt_multiplier=COALESCE($9,long_prompt_multiplier),
      founder_only=COALESCE($10,founder_only), is_active=COALESCE($11,is_active),
      compaction_trigger=CASE WHEN $13::boolean THEN $14::int ELSE compaction_trigger END, modified_by=$12::bigint, modified_on=now()
    WHERE model_code=$1 AND is_deleted=false`,
    [code, p.inputPricePer1M ?? null, p.outputPricePer1M ?? null, p.cacheReadPricePer1M ?? null, p.cacheWrite5mPricePer1M ?? null, p.cacheWrite1hPricePer1M ?? null,
     p.longPromptThreshold !== undefined, p.longPromptThreshold ?? null, p.longPromptMultiplier ?? null, p.founderOnly ?? null, p.isActive ?? null, by, p.compactionTrigger !== undefined, p.compactionTrigger ?? null]);
}
