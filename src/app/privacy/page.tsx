/**
 * Static "How your data is handled" page.
 * Placeholder copy structured per the spec; Akash will supply the final text.
 */
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shared/theme-toggle";


export const metadata = { title: "How your data is handled" };

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
        <Link href="/"><Logo size={32} className="text-lg" /></Link>
        <div className="flex items-center gap-1"><ThemeToggle className="rounded-full" /><Button asChild variant="ghost" className="btn-soft rounded-full"><Link href="/"><ArrowLeft data-icon="inline-start" /> Back</Link></Button></div>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-20">
        <div className="surface rounded-3xl border p-8 sm:p-10">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Internal policy</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">How your data is handled</h1>
          <p className="mt-2 text-muted-foreground">Plain-language note for the NUPI team. <span className="rounded bg-muted px-1.5 py-0.5 text-xs">Draft — final wording to follow</span></p>

          <div className="reply-prose mt-8 space-y-6">
            <Section title="What happens to a message you send">
              Your message goes from your browser to our own server, which attaches your team&apos;s instructions and forwards it to our AI provider (Anthropic) to generate the reply. The reply streams back the same way and the conversation is saved in our own database.
            </Section>
            <Section title="What Anthropic does with it">
              <ul>
                <li>Inputs and outputs are <strong>not used to train</strong> Anthropic&apos;s models by default.</li>
                <li>Anthropic keeps API data for a limited period (standard default is 30 days) for abuse monitoring, then deletes it. We cannot promise &ldquo;never stored by Anthropic&rdquo;.</li>
                <li>Anthropic does not sell or share the content with third parties.</li>
                <li>We never send thumbs up/down feedback to Anthropic; ratings stay in our database.</li>
              </ul>
            </Section>
            <Section title="Who can see your chats">
              Only you. Chat history is locked to its owner at the database level (row-level security). Admins see team-level usage percentages and costs, never content. Nobody can open another person&apos;s chats.
            </Section>
            <Section title="Deleting things">
              Deleting a chat removes its messages and uploaded files for good. If an admin deletes a user, all of that person&apos;s chats and files go with them. Backup copies age out within 30 days.
            </Section>
            <Section title="What not to paste">
              Passwords, full card numbers, customer identity documents or anything you would not put in an internal email.
            </Section>
            <Section title="Limits that protect the budget">
              Each person has a daily message cap. The whole team shares one monthly API credit; at 80% everyone sees a banner and at 100% the app pauses until the credit renews.
            </Section>
          </div>
        </div>
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      <div className="text-foreground/90">{children}</div>
    </section>
  );
}
