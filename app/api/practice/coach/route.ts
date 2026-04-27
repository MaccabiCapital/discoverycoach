import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { anthropic, MODELS } from "@/lib/anthropic/server";
import { DISCOVERY_COACH_SYSTEM_PROMPT } from "@/lib/prompts/discovery-coach";

export const maxDuration = 30;

const ROLLING_TURNS = 16;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { sim_id, transcript } = (await req.json()) as {
    sim_id?: string;
    transcript?: { role: "agent" | "user"; content: string }[];
  };
  if (!sim_id || !Array.isArray(transcript) || transcript.length === 0) {
    return NextResponse.json({ error: "missing sim_id or transcript" }, { status: 400 });
  }

  // Confirm ownership cheaply.
  const { data: sim } = await supabase
    .from("sims")
    .select("id")
    .eq("id", sim_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!sim) return NextResponse.json({ error: "sim not found" }, { status: 404 });

  const window = transcript.slice(-ROLLING_TURNS);
  const formatted = window
    .map((t) => `${t.role === "user" ? "REP" : "PROSPECT"}: ${t.content}`)
    .join("\n");

  const response = await anthropic().messages.create({
    model: MODELS.liveCoach,
    max_tokens: 350,
    system: DISCOVERY_COACH_SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content:
          "Here is the rolling transcript window from the call so far. " +
          "Respond with at most 3 short lines: next-best-question, signal flag, summary update.\n\n" +
          formatted,
      },
    ],
  });

  const first = response.content[0];
  const text = first && first.type === "text" ? first.text : "";

  return NextResponse.json({ text });
}
