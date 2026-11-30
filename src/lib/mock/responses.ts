/**
 * Canned assistant replies used by the UI prototype.
 * The real app streams from the Anthropic API via our server; here we
 * generate a plausible markdown reply per user type so the chat screen
 * can be exercised end to end (streaming, stop, regenerate, markdown).
 */
import type { UserType } from "@/shared/types";
import { USER_TYPES } from "@/shared/user-types";

const openers: Record<UserType, string[]> = {
  founder: ["Here is the short version for the founders.", "Leading with the recommendation:"],
  legal: ["Here is a structured view. Clause references are to the text you shared.", "Reviewing this carefully:"],
  marketing: ["Love it. Here are a few angles.", "Here's a punchy take."],
  sales: ["Here's a draft you can send today.", "Let's move this deal forward."],
  hr: ["Here is a neutral, employee-friendly version.", "Keeping this fair and clear:"],
  qa: ["Here is a reproducible breakdown.", "Thinking in edge cases:"],
  finance: ["Here are the figures with the working shown.", "Nothing rounded silently:"],
};

const closers: Record<UserType, string> = {
  founder: "**Decision requested:** approve the direction above, or ask the team for the missing figures first.",
  legal: "_Verify with counsel before relying on this._",
  marketing: "Want me to adapt this for LinkedIn, email or the blog?",
  sales: "**Suggested next step:** propose a 20-minute call this week to walk through pricing.",
  hr: "If this touches an individual's situation, a short conversation first is usually kinder than an email.",
  qa: "Tell me the environment and build number and I'll tighten the steps.",
  finance: "**Assumptions flagged:** currency and period as stated; totals re-checked and they tie.",
};

function pick<T>(arr: T[], seed: number) {
  return arr[seed % arr.length];
}

/** Build a markdown reply for a prompt. Deterministic for the same prompt length. */
export function mockReply(type: UserType, prompt: string, skillName?: string): string {
  const seed = prompt.length;
  const meta = USER_TYPES[type];
  const topic = prompt.trim().split(/\s+/).slice(0, 8).join(" ");
  const head = skillName ? `### ${skillName}\n\n` : "";

  const bodyByType: Record<UserType, string> = {
    founder: `## Summary\n\n- **Context:** ${topic}…\n- **What matters:** the margin trend, the cash runway and the execution risk.\n- **Recommendation:** proceed with a staged rollout; review at the next quarterly meeting.\n\n## Key numbers\n\n| Metric | Current | Target | Status |\n|---|---|---|---|\n| Gross margin | 41% | 45% | On track |\n| Monthly burn | 1.2M | 1.0M | Watch |\n| Active trade partners | 3,480 | 4,000 | Behind |\n\n## Questions for the team\n\n1. What is the single assumption that, if wrong, breaks the plan?\n2. Which cost line has the least owner accountability today?\n3. What would we stop doing to fund this?`,
    legal: `## 1. Scope\n\nThe text concerns: _${topic}…_\n\n## 2. Risk findings\n\n| Clause | Risk | Severity | Suggested redline |\n|---|---|---|---|\n| 4.2 Limitation of liability | Cap is one month of fees, below market | **High** | Raise cap to 12 months of fees |\n| 7.1 Termination | Counterparty may terminate for convenience on 10 days | **Medium** | Mutual 60-day notice |\n| 9 Data | No DPA referenced | **Medium** | Attach NUPI DPA |\n\n## 3. Plain-English reading\n\nClause 4.2 limits what we can recover if things go wrong. As drafted, our maximum recovery would be smaller than one typical incident.`,
    marketing: `## Campaign angle\n\n**Working line:** _"${topic}"_ reframed as a merchant benefit.\n\n### Three variants\n\n1. **Benefit-led** — "Get paid faster. Keep more of it."\n2. **Proof-led** — "Settlement by the next business day, every day."\n3. **Curiosity-led** — "What does your checkout cost you between 5pm and 9am?"\n\n### Suggested CTA\n\n> See your settlement timeline in 60 seconds.\n\n_No statistics above are invented; the proof-led line should be backed by the product sheet before use._`,
    sales: `**Subject:** Quick idea for ${topic.split(" ").slice(0, 3).join(" ")}\n\nHi [First name],\n\nI noticed your team is growing checkout volume. Most merchants at your stage lose a day of cash flow to slow settlement, and that is the one thing we fix.\n\nWould a 20-minute walkthrough next week be useful? I can show you the live settlement timeline on a test account.\n\nBest,\n[Your name]\n\n---\n\n### Likely objection\n\n*"Switching providers is painful."*\n\n- **Empathise:** it is, which is why we migrate you in parallel.\n- **Reframe:** the switching cost is one afternoon; the slow-settlement cost is every day.\n- **Prove:** offer a reference merchant of similar size.`,
    hr: `## Draft\n\n**Purpose.** ${topic}…\n\n**What this means for you.** The policy applies equally to everyone in the team. Nothing changes for existing arrangements until you have been consulted.\n\n**What to do.** If you have questions, reach out to your manager or People team. There is no deadline that affects you this week.\n\n**Tone check.** Wording is neutral and avoids assumptions about anyone's circumstances.\n\n> Handbook reference: Section 4, Working arrangements.`,
    qa: `## Test cases\n\n| ID | Title | Steps | Expected | Type |\n|---|---|---|---|---|\n| TC-01 | Happy path | 1. Open checkout 2. Pay with valid card | Payment succeeds, receipt shown | Positive |\n| TC-02 | Expired card | 1. Open checkout 2. Pay with expired card | Clear error, no charge | Negative |\n| TC-03 | Max amount | Pay exactly the limit | Succeeds | Boundary |\n| TC-04 | Limit + 0.01 | Pay just above the limit | Rejected with message | Boundary |\n\n## Edge cases often missed\n\n- Double submit on a slow network\n- Session expiry mid-payment\n- Currency with zero decimals\n\n\`\`\`bash\n# Reproduce TC-04 on staging\ncurl -X POST https://staging.example/pay -d amount=100000.01\n\`\`\``,
    finance: `## Working\n\n| Line | Amount | Note |\n|---|---|---|\n| Revenue | 1,240,500.00 | per ledger |\n| COGS | (731,895.00) | 59.0% of revenue |\n| **Gross profit** | **508,605.00** | ties to the trial balance |\n| Opex | (402,110.25) | includes 12,000.00 accrual |\n| **EBITDA** | **106,494.75** | |\n\n**Check:** 1,240,500.00 − 731,895.00 = 508,605.00 ✓\n\n**Variance vs budget:** +18,230.50 (+20.7%), mostly timing: the Q2 marketing spend slipped into next month.\n\n_Topic: ${topic}…_`,
  };

  void meta;
  return `${head}${pick(openers[type], seed)}\n\n${bodyByType[type]}\n\n${closers[type]}`;
}

/** Auto-title: first few words of the first user message, title-cased. */
export function mockTitle(firstMessage: string): string {
  const words = firstMessage.replace(/\s+/g, " ").trim().split(" ").slice(0, 6);
  const t = words.join(" ");
  return t.length > 42 ? t.slice(0, 40) + "…" : t || "New chat";
}

/** Rough token estimate so the usage meter moves in the prototype. */
export function estimateTokens(text: string) {
  return Math.max(1, Math.round(text.length / 4));
}
