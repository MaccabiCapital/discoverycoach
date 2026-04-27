import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { anthropic, MODELS } from "@/lib/anthropic/server";
import { getTranscript, leaveCall, normalize, asTextForCoach } from "@/lib/recall/server";
import { DISCOVERY_COACH_SCORING_PROMPT } from "@/lib/prompts/discovery-coach";

export const maxDuration = 90;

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
    .select("id, started_at, recall_bot_id, mode")
    .eq("id", sim_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!sim) return NextResponse.json({ error: "sim not found" }, { status: 404 });

  // Tell Recall to leave first; ignore failures (bot may have been auto-removed).
  if (sim.recall_bot_id) {
    try {
      await leaveCall(sim.recall_bot_id as string);
    } catch (err) {
      console.error("[/api/live/end] leaveCall failed", err);
    }
  }

  const endedAt = new Date();
  const startedAt = sim.started_at ? new Date(sim.started_at as string) : endedAt;
  const duration = Math.max(0, Math.round((endedAt.getTime() - startedAt.getTime()) / 1000));

  await admin()
    .from("sims")
    .update({
      status: "completed",
      ended_at: endedAt.toISOString(),
      duration_seconds: duration,
    })
    .eq("id", sim.id);

  if (sim.recall_bot_id) {
    try {
      // Brief pause so Recall finalizes the captions.
      await new Promise((r) => setTimeout(r, 3000));
      const segments = await getTranscript(sim.recall_bot_id as string);
      const turns = normalize(segments, your_name ?? "");

      await admin()
        .from("transcripts")
        .upsert(
          { sim_id: sim.id, segments: turns, raw: segments },
          { onConflict: "sim_id" },
        );

      const text = asTextForCoach(turns);
      if (text.length > 0) {
        await scoreSim(sim.id as string, text);
      }
    } catch (err) {
      console.error("[/api/live/end] scoring failed", err);
    }
  }

  return NextResponse.json({ ok: true, sim_id: sim.id });
}

async function scoreSim(simId: string, transcriptText: string) {
  const response = await anthropic().messages.create({
    model: MODELS.scoring,
    max_tokens: 4096,
    system: DISCOVERY_COACH_SCORING_PROMPT,
    messages: [
      { role: "user", content: transcriptText },
      { role: "assistant", content: "{" },
    ],
  });

  const first = response.content[0];
  const body = "{" + (first && first.type === "text" ? first.text : "");

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch (err) {
    console.error("[scoreSim] parse failed", err, body.slice(0, 400));
    return;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p = parsed as any;
  await admin().from("scores").upsert(
    {
      sim_id: simId,
      phase_coverage: p.phase_coverage ?? {},
      signals: p.signals ?? [],
      deal_summary: p.deal_summary ?? {},
      fix_next_time: Array.isArray(p.fix_next_time) ? p.fix_next_time : [],
      deal_score: p.deal_score ?? { score: 0, rationale: "" },
    },
    { onConflict: "sim_id" },
  );
}
