import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: playbook } = await supabase
    .from("playbooks")
    .select("offer, icp, top_objections")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!playbook?.offer || !playbook?.icp) redirect("/onboarding");

  type PersonaRow = {
    id: string;
    slug: string;
    name: string;
    tagline: string;
    description: string;
  };
  const { data } = await supabase
    .from("personas")
    .select("id, slug, name, tagline, description")
    .eq("is_generic", true)
    .order("slug");
  const personas: PersonaRow[] = (data ?? []) as PersonaRow[];

  const { data: customData } = await supabase
    .from("personas")
    .select("id, slug, name, tagline, description")
    .eq("is_generic", false)
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });
  const customPersonas: PersonaRow[] = (customData ?? []) as PersonaRow[];

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Practice a discovery call</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Pick a prospect. Run a 15-minute discovery. Get scored after.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {personas.map((p) => (
          <Link
            key={p.id}
            href={`/practice/${p.slug}`}
            className="group rounded-xl border border-neutral-800 bg-neutral-900 hover:border-neutral-700 hover:bg-neutral-900/60 transition p-5"
          >
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-medium tracking-tight">{p.name}</h2>
              <span className="text-xs text-neutral-500 group-hover:text-neutral-300">Start →</span>
            </div>
            <p className="text-sm text-neutral-300 mt-2">{p.tagline}</p>
            <p className="text-xs text-neutral-500 mt-3 leading-relaxed">{p.description}</p>
          </Link>
        ))}
      </div>

      {customPersonas.length > 0 && (
        <div className="mt-10">
          <h2 className="text-lg font-medium tracking-tight">Your custom personas</h2>
          <p className="text-neutral-400 text-sm mt-1">
            Generated from your past calls. Practice against the prospects you keep losing to.
          </p>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {customPersonas.map((p) => (
              <Link
                key={p.id}
                href={`/practice/${p.slug}`}
                className="group rounded-xl border border-neutral-800 bg-neutral-900 hover:border-neutral-700 hover:bg-neutral-900/60 transition p-5"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-medium tracking-tight">{p.name}</h3>
                  <span className="text-xs text-neutral-500 group-hover:text-neutral-300">Start →</span>
                </div>
                <p className="text-sm text-neutral-300 mt-2">{p.tagline}</p>
                <p className="text-xs text-neutral-500 mt-3 leading-relaxed">{p.description}</p>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="mt-10">
        <h2 className="text-lg font-medium tracking-tight">Or coach a real call</h2>
        <p className="text-neutral-400 text-sm mt-1">
          Send our bot into a Zoom, Meet, or Teams call. Get the same sidebar coaching and scored breakdown on a real prospect.
        </p>
        <Link
          href="/live"
          className="group mt-3 block rounded-xl border border-neutral-800 bg-neutral-900 hover:border-neutral-700 hover:bg-neutral-900/60 transition p-5"
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-medium tracking-tight">Start a live or recap session →</span>
            <span className="text-xs text-neutral-500 group-hover:text-neutral-300">Paste meeting URL</span>
          </div>
          <p className="text-xs text-neutral-500 mt-2 leading-relaxed">
            Live coach (sidebar during the call) or recap-only (just score me after).
          </p>
        </Link>
      </div>

      <div className="mt-8 rounded-lg border border-neutral-900 bg-neutral-950 p-4 text-xs text-neutral-500">
        <span className="text-neutral-300">Your offer:</span> {playbook.offer}{" "}
        <Link href="/onboarding" className="ml-2 text-neutral-300 hover:text-white underline-offset-2 hover:underline">
          Edit playbook
        </Link>
      </div>
    </div>
  );
}
