import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { anthropic, MODELS } from "@/lib/anthropic/server";
import { fetchTranscript } from "@/lib/retell/transcript";
import { DISCOVERY_COACH_SCORING_PROMPT } from "@/lib/prompts/discovery-coach";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { sim_id } = (await req.json()) as { sim_id?: string };
  if (!sim_id) return NextResponse.json({ error: "missing sim_id" }, { status: 400 });

  const { data: sim } = await supabase
    .from("sims")
    .select("id, started_at, retell_call_id")
    .eq("id", sim_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!sim) return NextResponse.json({ error: "sim not found" }, { status: 404 });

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

  // Best-effort transcript + scoring. If anything fails, the sim is still
  // marked completed and the user can navigate to /results — the page will
  // surface "scoring failed" instead of hanging.
  if (sim.retell_call_id) {
    try {
      const { text, turns, raw } = await fetchTranscript(sim.retell_call_id as string);

      await admin()
        .from("transcripts")
        .upsert({ sim_id: sim.id, segments: turns, raw }, { onConflict: "sim_id" });

      if (turns.length > 0) {
        await scoreSim(sim.id as string, text);
      }
    } catch (err) {
      console.error("[/api/practice/end] scoring failed", err);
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
    console.error("[scoreSim] could not parse Claude output", err, body.slice(0, 400));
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
