/** Picks a 3D icon for a skill from its name/description, so admins never choose one by hand. */
const RULES: [RegExp, string][] = [
  [/email|mail|outreach|reminder|nurture/i, "mail"], [/contract|clause|agreement|nda|legal|terms/i, "scales"], [/review|audit|check|inspect|risk/i, "magnifier"],
  [/bug|defect|error|log/i, "bug"], [/test|regression|case/i, "checklist"], [/invoice|payment|budget|cost|cash|expense|finance|number|reconcile|variance/i, "calculator"],
  [/chart|report|summary|brief|metric|kpi|okr|forecast|update/i, "chart"], [/campaign|social|post|headline|tagline|brand|marketing|launch/i, "megaphone"],
  [/blog|article|write|draft|copy|rewrite|edit|note/i, "pen"], [/interview|hire|job|role|candidate|onboard/i, "briefcase"], [/policy|handbook|explain|guide|faq/i, "book"],
  [/feedback|review cycle|performance|script|conversation|sensitive/i, "heart"], [/call|meeting|crm|follow/i, "speech"], [/proposal|pitch|deck|presentation/i, "rocket"],
  [/plan|roadmap|strategy|decision|pros|cons/i, "target"], [/question|ask|discover/i, "question"], [/compare|version|diff/i, "shuffle"], [/compliance|privacy|data|gdpr|dpa|security/i, "shield"],
  [/api|integration|endpoint|plug/i, "plug"], [/release|ship|package|sign-?off/i, "package"], [/calendar|schedule|90|plan/i, "calendar"],
];
export function guessSkillIcon(text: string): string {
  for (const [re, icon] of RULES) if (re.test(text)) return icon;
  return "sparkles";
}
