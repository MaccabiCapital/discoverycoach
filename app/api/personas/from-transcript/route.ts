import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { anthropic, MODELS } from "@/lib/anthropic/server";
import {
  PERSONA_GENERATOR_SYSTEM_PROMPT,
  slugifyPersonaName,
} from "@/lib/prompts/persona-generator";

export const maxDuration = 60;

type Turn = { role: "agent" | "user" | "rep" | "prospect"; content: string };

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
    .select("id")
    .eq("id", sim_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!sim) return NextResponse.json({ error: "sim not found" }, { status: 404 });

  // Avoid duplicate generation
  const { data: existing } = await supabase
    .from("personas")
    .select("id, slug, name")
    .eq("source_sim_id", sim_id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ persona: existing, alreadyExists: true });
  }

  const { data: tr } = await supabase
    .from("transcripts")
    .select("segments")
    .eq("sim_id", sim_id)
    .maybeSingle();
  const segments: Turn[] = ((tr?.segments as Turn[] | null) ?? []) as Turn[];
  if (!segments.length) {
    return NextResponse.json({ error: "no transcript yet" }, { status: 409 });
  }

  const text = segments
    .filter((t) => t.content)
    .map((t) => {
      const isRep = t.role === "user" || t.role === "rep";
      return `${isRep ? "REP" : "PROSPECT"}: ${t.content}`;
    })
    .join("\n");

  const response = await anthropic().messages.create({
    model: MODELS.scoring,
    max_tokens: 4096,
    system: PERSONA_GENERATOR_SYSTEM_PROMPT,
    messages: [
      { role: "user", content: text },
      { role: "assistant", content: "{" },
    ],
  });

  const first = response.content[0];
  const body = "{" + (first && first.type === "text" ? first.text : "");

  let parsed: { name?: string; tagline?: string; description?: string; system_prompt?: string };
  try {
    parsed = JSON.parse(body);
  } catch (err) {
    console.error("[persona-generator] parse failed", err, body.slice(0, 400));
    return NextResponse.json({ error: "model output unparseable" }, { status: 502 });
  }
  if (!parsed.name || !parsed.system_prompt) {
    return NextResponse.json({ error: "model output incomplete" }, { status: 502 });
  }

  const baseSlug = slugifyPersonaName(parsed.name) + "-" + sim_id.slice(0, 6);

  const { data: inserted, error: insertErr } = await admin()
    .from("personas")
    .insert({
      slug: baseSlug,
      name: parsed.name,
      tagline: parsed.tagline ?? "",
      description: parsed.description ?? "",
      system_prompt: parsed.system_prompt,
      retell_dynamic_variables: { user_offer: "", user_icp: "", user_objections: "" },
      is_generic: false,
      owner_id: user.id,
      source_sim_id: sim_id,
    })
    .select("id, slug, name")
    .single();

  if (insertErr || !inserted) {
    console.error("[persona-generator] insert failed", insertErr);
    return NextResponse.json({ error: "could not save persona" }, { status: 500 });
  }

  return NextResponse.json({ persona: inserted, alreadyExists: false });
}
