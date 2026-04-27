import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { sim_id } = (await req.json()) as { sim_id?: string };
  if (!sim_id) return NextResponse.json({ error: "missing sim_id" }, { status: 400 });

  // Confirm ownership
  const { data: sim } = await supabase
    .from("sims")
    .select("id, started_at")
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

  // Note: full transcript + scoring will be wired via Retell post-call webhook
  // in a follow-up commit. For now, the call_id on the sim row is the join key.

  return NextResponse.json({ ok: true });
}
