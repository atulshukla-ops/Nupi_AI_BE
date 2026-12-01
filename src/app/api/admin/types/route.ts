/**
 * POST { label, mascot, look, plural?, who?, personality?, tagline?, defaultModel? } — add a team (full admins only).
 * The team gets a code made from its name, which never changes afterwards. It starts with a $0 budget,
 * an empty prompt and no skills; those are set on the same screen as for any other team.
 */
import { requireFullAdmin, errorResponse, requestMeta, HttpError } from "@/server/auth";
import { q, one, withTransaction } from "@/server/db";
import { adminTypeCreate, parseBody } from "@/server/schemas";
import { audit, typeSettings } from "@/server/repo";
export const runtime = "nodejs";

const MAX_TEAMS = 20;

export async function POST(req: Request) {
  try {
    const me = await requireFullAdmin();
    const b = await parseBody(req, adminTypeCreate);
    const { ip, device } = await requestMeta();
    const code = await withTransaction(async () => {
      // One team is added at a time, so two admins cannot end up with the same code or name.
      await q(`SELECT pg_advisory_xact_lock(hashtext('nupi_ai.user_type_master.create'))`);
      const live = await q<{ type_name: string }>(`SELECT type_name FROM user_type_master WHERE is_deleted=false`);
      if (live.length >= MAX_TEAMS) throw new HttpError(400, `There can be at most ${MAX_TEAMS} teams`);
      if (live.some((t) => t.type_name.toLowerCase() === b.label.toLowerCase())) throw new HttpError(400, "A team with that name already exists");
      if (b.defaultModel) {
        const m = await one<{ founder_only: boolean }>(`SELECT founder_only FROM ai_model_master WHERE model_code=$1 AND is_deleted=false AND is_active=true`, [b.defaultModel]);
        if (!m) throw new HttpError(400, "That model is not available");
        if (m.founder_only) throw new HttpError(400, "That model is for the Founders team only");
      }
      // A code is kept for good, even by a deleted team, so earlier records stay unambiguous.
      const base = (b.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/^[^a-z]+/, "") || "team").slice(0, 40).replace(/-+$/, "");
      const stem = base.length >= 2 ? base : "team";
      const taken = new Set((await q<{ type_code: string }>(`SELECT type_code FROM user_type_master`)).map((r) => r.type_code));
      let c = stem;
      for (let i = 2; taken.has(c); i++) c = `${stem}-${i}`;
      const r = await one<{ id: string }>(`
        INSERT INTO user_type_master (type_code, type_name, plural_name, who, mascot_name, personality, tagline, look, system_prompt, default_model_id, monthly_budget_usd, is_unlimited, sort_order, created_by, created_on, creator_ip, creator_device)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'',(SELECT ai_model_master_id FROM ai_model_master WHERE model_code=$9 AND is_deleted=false),0,false,
                (SELECT COALESCE(max(sort_order),0)+1 FROM user_type_master),$10::bigint,now(),$11,$12) RETURNING user_type_master_id AS id`,
        [c, b.label, b.plural ?? b.label, b.who ?? `${b.label} team`, b.mascot, b.personality ?? null, b.tagline ?? "", b.look, b.defaultModel ?? "claude-sonnet-5-5", me.id, ip, device]);
      await audit(me.id, "type.create", "user_type", r!.id, { type: c, name: b.label, look: b.look }, ip, device);
      return c;
    });
    return Response.json({ type: code, typeSettings: await typeSettings() });
  } catch (e) { return errorResponse(e); }
}
