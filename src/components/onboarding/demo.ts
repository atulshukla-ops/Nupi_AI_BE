/** Tiny scripted demos per team for the playable onboarding stage and the guided tour. */
import type { UserType } from "@/shared/types";

export interface Demo { chip: string; prompt: string; reply: string }

export const DEMOS: Record<UserType, Demo[]> = {
  founder: [
    { chip: "Investor update", prompt: "Draft this month's investor update from my notes: IRIS live with two new enterprise clients, MANDI GMV up, hiring two AEs.", reply: "**Highlights:** IRIS live at two new enterprise accounts; MANDI redemptions up month on month.\n**Metrics:** net revenue retention holding; CAC payback shortening.\n**Asks:** intros to building-materials and FMCG channel heads." },
    { chip: "Tough questions", prompt: "What should I ask the team before approving the Offers Engine roadmap?", reply: "1. Which single assumption breaks the plan if wrong?\n2. What would we stop doing to fund it?\n3. Which client has asked for this unprompted?\n4. How does it compound IRIS and AURA, not compete with them?" },
    { chip: "Pros and cons", prompt: "Pros and cons of entering the pharma channel now?", reply: "**For:** compliance-monitoring fit with Retail Intelligence, under-served distributors.\n**Against:** long sales cycles, regulatory nuance.\n**Call:** one design partner in Q1, decide in Q2." },
  ],
  legal: [
    { chip: "Review a contract", prompt: "Review clause 4.2 of this MSA for risk.", reply: "**Clause 4.2** caps liability at one month of fees, well below market.\n**Severity:** High. **Redline:** 12 months of fees.\n_Verify with counsel before relying on this._" },
    { chip: "Plain English", prompt: "Explain the indemnity clause simply.", reply: "If their software causes a third party to sue us, they pay the costs. It does not cover our own mistakes." },
    { chip: "Compliance checklist", prompt: "Checklist for onboarding a crypto merchant?", reply: "Licensing · enhanced KYC · source-of-funds · travel rule · card-scheme rules · contract addendum." },
  ],
  marketing: [
    { chip: "3 social variants", prompt: "Three LinkedIn posts for the settlement launch.", reply: "1. **Benefit:** Get paid by tomorrow. Every day.\n2. **Proof:** Next-business-day settlement, no exceptions.\n3. **Curiosity:** What does 5pm to 9am cost your cash flow?" },
    { chip: "Campaign brief", prompt: "Brief for the Q1 SME campaign.", reply: "**Objective:** 400 sign-ups. **Audience:** SME owners. **Message:** faster cash, no surprises. **Channels:** LinkedIn, email, partner webinars." },
    { chip: "Headlines", prompt: "Ten headline ideas for the pricing page.", reply: "Transparent pricing. No asterisks. · One rate, every card. · Know your fee before you tap…" },
  ],
  sales: [
    { chip: "Cold email", prompt: "Cold email to a retail chain's finance lead.", reply: "Hi Priya, most retailers your size lose a day of cash to slow settlement. We fix exactly that. Worth 20 minutes next week?" },
    { chip: "Handle an objection", prompt: "They say switching is too painful.", reply: "**Empathise:** it is, which is why we migrate in parallel.\n**Reframe:** switching costs an afternoon; slow settlement costs every day.\n**Prove:** reference merchant of similar size." },
    { chip: "CRM notes", prompt: "Turn these call notes into CRM format.", reply: "**Company:** Acme Retail · **Stage:** Demo done · **Pain:** reconciliation · **Next step:** pricing call Thu." },
  ],
  hr: [
    { chip: "Job description", prompt: "JD for a Payments Support Specialist.", reply: "**Role:** first line for merchant queries.\n**You'll:** resolve tickets, spot patterns, improve docs.\n**You bring:** empathy, clarity, curiosity. Inclusive language throughout." },
    { chip: "Policy explainer", prompt: "Explain the new remote-work policy simply.", reply: "Three days in office, two anywhere. Talk to your manager if a week needs to be different. Handbook §4." },
    { chip: "Sensitive script", prompt: "Talking points for a performance conversation.", reply: "Open with intent · share specific observations · ask for their view · agree two next steps · follow up in writing. Neutral wording throughout." },
  ],
  qa: [
    { chip: "Test cases", prompt: "Test cases for the refund flow.", reply: "| ID | Case | Expected |\n|---|---|---|\n| TC-01 | Full refund | Status refunded |\n| TC-02 | Partial > total | Rejected |\n| TC-03 | Double submit | One refund only |" },
    { chip: "Bug report", prompt: "Turn this into a bug report.", reply: "**Title:** Refund button double-fires on slow network\n**Steps:** 1. Throttle 2. Click Refund twice\n**Expected:** one refund **Actual:** two\n**Severity:** S2" },
    { chip: "Edge cases", prompt: "Edge cases for currency selection?", reply: "Zero-decimal currencies · switching mid-checkout · unsupported currency · locale formatting · rounding on partial refunds." },
  ],
  finance: [
    { chip: "Check the numbers", prompt: "Do these subtotals add up?", reply: "Revenue 1,240,500.00 − COGS 731,895.00 = **508,605.00** ✓\nOpex line 3 is off by **12.50**; the accrual was double-counted." },
    { chip: "Explain a variance", prompt: "Why is marketing 20% over budget?", reply: "Mostly timing: Q2 campaign spend landed in May. Underlying run-rate is +4%, not +20%." },
    { chip: "Board summary", prompt: "Summarise this sheet for the board.", reply: "Three messages: margin up, cash steady, one cost line to watch. Table attached. Assumptions flagged." },
  ],
};
