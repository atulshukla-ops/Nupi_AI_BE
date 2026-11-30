import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { fakeAnthropic } from "./fake-model";
import { testMode } from "./test-mode";

let client: Anthropic | null = null;

/** Server-only client. The key never reaches the browser. */
export function anthropic(): Anthropic {
  if (client) return client;
  // A stand-in model for tests and for local work without a key. Never in production (see fake-model.ts).
  if (process.env.FAKE_MODEL === "1" && (process.env.NODE_ENV !== "production" || testMode())) return (client = fakeAnthropic());
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set in .env.local");
  const workspace = process.env.ANTHROPIC_WORKSPACE_ID?.trim();
  client = new Anthropic({
    apiKey,
    // 429 and 5xx are retried with backoff, honouring retry-after, before the person sees an error.
    maxRetries: 4,
    defaultHeaders: workspace ? { "anthropic-workspace-id": workspace } : undefined,
  });
  return client;
}
