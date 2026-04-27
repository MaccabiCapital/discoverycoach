import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { retell } from "@/lib/retell/server";
import { fillPersonaPrompt, firstName } from "@/lib/personas";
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
        message: `You've used your ${gate.limit} ${gate.tier} calls this month. Upgrade to keep practicing.`,
        tier: gate.tier,
        used: gate.usedThisMonth,
        limit: gate.limit,
      },
      { status: 402 },
    );
  }

  const { persona_slug } = (await req.json()) as { persona_slug?: string };
  if (!persona_slug) {
    return NextResponse.json({ error: "missing persona_slug" }, { status: 400 });
  }

  const { data: persona } = await supabase
    .from("personas")
    .select("id, name, system_prompt")
    .eq("slug", persona_slug)
    .maybeSingle();
  if (!persona) return NextResponse.json({ error: "persona not found" }, { status: 404 });

  const { data: playbook } = await supabase
    .from("playbooks")
    .select("offer, icp, top_objections")
    .eq("user_id", user.id)
    .maybeSingle();

  const personaPrompt = fillPersonaPrompt(persona.system_prompt as string, {
    offer: (playbook?.offer as string | null) ?? null,
    icp: (playbook?.icp as string | null) ?? null,
    top_objections: (playbook?.top_objections as string[] | null) ?? null,
  });
  const prospectName = firstName(persona.name as string);

  const { data: sim, error: simErr } = await supabase
    .from("sims")
    .insert({
      user_id: user.id,
      persona_id: persona.id,
      mode: "practice",
      status: "pending",
    })
    .select("id")
    .single();
  if (simErr || !sim) {
    return NextResponse.json({ error: "could not create sim" }, { status: 500 });
  }

  const webCall = await retell().call.createWebCall({
    agent_id: process.env.RETELL_PROSPECT_AGENT_ID!,
    retell_llm_dynamic_variables: {
      persona_prompt: personaPrompt,
      prospect_name: prospectName,
    },
    metadata: { sim_id: sim.id, user_id: user.id },
  });

  await admin()
    .from("sims")
    .update({
      retell_call_id: webCall.call_id,
      status: "in_progress",
      started_at: new Date().toISOString(),
    })
    .eq("id", sim.id);

  return NextResponse.json({
    sim_id: sim.id,
    call_id: webCall.call_id,
    access_token: webCall.access_token,
    prospect_name: prospectName,
  });
}
