import Anthropic from "@anthropic-ai/sdk";

let cached: Anthropic | null = null;

export function anthropic() {
  if (!cached) {
    cached = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
  }
  return cached;
}

/** Latest model IDs we use. Centralized so we can rev them in one place. */
export const MODELS = {
  liveCoach: "claude-sonnet-4-6",
  scoring: "claude-opus-4-7",
} as const;
