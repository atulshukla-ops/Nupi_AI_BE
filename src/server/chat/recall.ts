import "server-only";
/**
 * Runs the model's "search past chats" request. The person whose chats are
 * searched always comes from the signed-in session, never from the model, so
 * nothing the model (or text it has read) says can reach someone else's chats.
 */
import { q } from "../db";
import { formatRecall, MAX_RESULTS, recallTsQuery, type RecallHit } from "./recall-rules";

export async function searchPastChats(userId: string, currentChatId: string, query: string): Promise<string> {
  const shown = query.replace(/\s+/g, " ").trim().slice(0, 200);
  const tsq = recallTsQuery(query);
  if (!tsq) return formatRecall(shown, []);
  // Other chats of this person only; deleted and temporary chats are never searched.
  // At most two excerpts per chat, so one long chat cannot crowd out the rest.
  const rows = await q<{ title: string; created_on: Date; role: "user" | "assistant"; excerpt: string }>(`
    WITH hits AS (
      SELECT c.title, m.created_on, m.role, m.content, ts_rank(m.content_tsv, query) AS rank,
             row_number() OVER (PARTITION BY c.chat_master_id ORDER BY ts_rank(m.content_tsv, query) DESC, m.chat_messages_id DESC) AS in_chat
      FROM chat_messages m
      JOIN chat_master c ON c.chat_master_id = m.chat_master_id,
           to_tsquery('simple', $3) AS query
      WHERE c.users_master_id = $1::bigint AND c.chat_master_id <> $2::bigint
        AND c.is_deleted = false AND c.is_temporary = false AND m.is_deleted = false
        AND (m.role = 'user' OR m.status IN ('complete','stopped','truncated'))
        AND m.content_tsv @@ query
    )
    SELECT title, created_on, role,
           ts_headline('simple', left(content, 20000), to_tsquery('simple', $3), 'MaxFragments=2, MaxWords=70, MinWords=25, StartSel="", StopSel="", FragmentDelimiter=" ... "') AS excerpt
    FROM hits WHERE in_chat <= 2 ORDER BY rank DESC, created_on DESC LIMIT $4::int`,
    [userId, currentChatId, tsq, MAX_RESULTS]);
  const hits: RecallHit[] = rows.map((r) => ({
    chatTitle: r.title.replace(/["\n\r]/g, " ").slice(0, 120),
    date: r.created_on.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
    role: r.role,
    excerpt: r.excerpt,
  }));
  return formatRecall(shown, hits);
}
