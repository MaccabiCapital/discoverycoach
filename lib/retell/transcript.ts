import { retell } from "./server";

export type TranscriptTurn = {
  role: "agent" | "user";
  content: string;
};

/**
 * Fetch the transcript for a Retell call, with one short retry — Retell needs
 * a beat after disconnect to finalize the transcript object.
 */
export async function fetchTranscript(callId: string): Promise<{
  text: string;
  turns: TranscriptTurn[];
  raw: unknown;
}> {
  // Brief delay so Retell can finalize.
  await new Promise((r) => setTimeout(r, 1500));

  let call = await retell().call.retrieve(callId);
  let turns = normalize(call);

  if (turns.length === 0) {
    await new Promise((r) => setTimeout(r, 2500));
    call = await retell().call.retrieve(callId);
    turns = normalize(call);
  }

  const text = turns
    .map((t) => `${t.role === "user" ? "REP" : "PROSPECT"}: ${t.content}`)
    .join("\n");

  return { text, turns, raw: call };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalize(call: any): TranscriptTurn[] {
  const obj = call?.transcript_object;
  if (Array.isArray(obj)) {
    return obj
      .filter(
        (t: { role?: string; content?: string }) =>
          (t.role === "agent" || t.role === "user") && typeof t.content === "string",
      )
      .map((t: { role: "agent" | "user"; content: string }) => ({
        role: t.role,
        content: t.content,
      }));
  }
  return [];
}
