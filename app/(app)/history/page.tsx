import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function HistoryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  type SimRow = {
    id: string;
    mode: string;
    status: string;
    started_at: string | null;
    ended_at: string | null;
    duration_seconds: number | null;
    persona: { name: string } | { name: string }[] | null;
  };

  const { data } = await supabase
    .from("sims")
    .select("id, mode, status, started_at, ended_at, duration_seconds, persona:personas(name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const sims: SimRow[] = (data ?? []) as SimRow[];

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">History</h1>
      <p className="text-neutral-400 text-sm mt-1">Your past practice and live calls.</p>

      {sims.length === 0 ? (
        <div className="mt-8 rounded-xl border border-neutral-800 bg-neutral-900 p-8 text-center">
          <p className="text-sm text-neutral-400">No calls yet.</p>
          <Link
            href="/home"
            className="inline-block mt-3 text-sm text-white underline-offset-2 hover:underline"
          >
            Run your first practice call →
          </Link>
        </div>
      ) : (
        <div className="mt-6 divide-y divide-neutral-900 rounded-xl border border-neutral-800 bg-neutral-900 overflow-hidden">
          {sims.map((s) => {
            const persona = Array.isArray(s.persona) ? s.persona[0] : s.persona;
            const dur =
              typeof s.duration_seconds === "number" && s.duration_seconds > 0
                ? `${Math.floor(s.duration_seconds / 60)}m ${s.duration_seconds % 60}s`
                : "—";
            return (
              <div key={s.id} className="px-5 py-4 flex items-center justify-between">
                <div>
                  <div className="text-sm">{persona?.name ?? "Unknown persona"}</div>
                  <div className="text-xs text-neutral-500 mt-0.5">
                    {s.mode} · {s.status} · {dur}
                    {s.started_at ? ` · ${new Date(s.started_at).toLocaleString()}` : ""}
                  </div>
                </div>
                <span className="text-xs text-neutral-600">Scoring (next commit)</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
