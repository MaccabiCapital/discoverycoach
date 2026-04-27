import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { anthropic, MODELS } from "@/lib/anthropic/server";
import { DISCOVERY_COACH_SYSTEM_PROMPT } from "@/lib/prompts/discovery-coach";
import { getTranscript, normalize, asTextForCoach } from "@/lib/recall/server";

export const maxDuration = 30;

const ROLLING_TURNS = 16;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { sim_id, your_name } = (await req.json()) as {
    sim_id?: string;
    your_name?: string;
  };
  if (!sim_id) return NextResponse.json({ error: "missing sim_id" }, { status: 400 });

  const { data: sim } = await supabase
    .from("sims")
    .select("id, mode, recall_bot_id")
    .eq("id", sim_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!sim) return NextResponse.json({ error: "sim not found" }, { status: 404 });
  if (sim.mode !== "live") {
    return NextResponse.json({ error: "coach is only for live mode" }, { status: 400 });
  }
  if (!sim.recall_bot_id) {
    return NextResponse.json({ text: "", turns: 0 });
  }

  let segments;
  try {
    segments = await getTranscript(sim.recall_bot_id as string);
  } catch (err) {
    console.error("[/api/live/coach] transcript fetch failed", err);
    return NextResponse.json({ text: "", turns: 0 });
  }

  const turns = normalize(segments, your_name ?? "");
  const filtered = turns.filter((t) => t.content);
  if (filtered.length < 2) return NextResponse.json({ text: "", turns: filtered.length });

  const window = filtered.slice(-ROLLING_TURNS);
  const formatted = asTextForCoach(window);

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

  return NextResponse.json({ text, turns: filtered.length });
}
