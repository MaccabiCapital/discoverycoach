import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { createBot } from "@/lib/recall/server";
import { checkAndCountUsage } from "@/lib/billing/limits";

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const gate = await checkAndCountUsage(user.id);
  if (!gate.ok) {
    return NextResponse.json(
      {
        error: "over_limit",
        message: `You've used your ${gate.limit} ${gate.tier} calls this month. Upgrade to keep coaching.`,
        tier: gate.tier,
        used: gate.usedThisMonth,
        limit: gate.limit,
      },
      { status: 402 },
    );
  }

  const { meeting_url, mode, your_name } = (await req.json()) as {
    meeting_url?: string;
    mode?: "live" | "recap";
    your_name?: string;
  };
  if (!meeting_url) return NextResponse.json({ error: "missing meeting_url" }, { status: 400 });
  if (mode !== "live" && mode !== "recap") {
    return NextResponse.json({ error: "invalid mode" }, { status: 400 });
  }

  const { data: sim, error: simErr } = await supabase
    .from("sims")
    .insert({
      user_id: user.id,
      mode,
      meeting_url,
      status: "pending",
    })
    .select("id")
    .single();
  if (simErr || !sim) {
    return NextResponse.json({ error: "could not create sim" }, { status: 500 });
  }

  let bot;
  try {
    bot = await createBot({
      meetingUrl: meeting_url,
      botName: "DiscoveryCoach",
      metadata: { sim_id: sim.id, user_id: user.id, your_name: your_name ?? "" },
    });
  } catch (err) {
    await admin().from("sims").update({ status: "failed" }).eq("id", sim.id);
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  await admin()
    .from("sims")
    .update({
      recall_bot_id: bot.id,
      status: "in_progress",
      started_at: new Date().toISOString(),
    })
    .eq("id", sim.id);

  return NextResponse.json({
    sim_id: sim.id,
    bot_id: bot.id,
  });
}
