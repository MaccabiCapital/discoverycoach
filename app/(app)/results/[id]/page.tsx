import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GeneratePersonaButton from "@/components/GeneratePersonaButton";

type ScoreRow = {
  phase_coverage: Record<string, { score: number; notes: string }>;
  signals: { type: "buying" | "yellow" | "red"; quote: string; acknowledged: boolean }[];
  deal_summary: Record<string, string>;
  fix_next_time: string[];
  deal_score: { score: number; rationale: string };
};

type SimRow = {
  id: string;
  status: string;
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  persona: { name: string; tagline: string } | { name: string; tagline: string }[] | null;
};

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: simData } = await supabase
    .from("sims")
    .select("id, status, started_at, ended_at, duration_seconds, persona:personas(name, tagline)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!simData) notFound();
  const sim = simData as SimRow;
  const persona = Array.isArray(sim.persona) ? sim.persona[0] : sim.persona;

  const { data: scoreData } = await supabase
    .from("scores")
    .select("phase_coverage, signals, deal_summary, fix_next_time, deal_score")
    .eq("sim_id", id)
    .maybeSingle();
  const score = scoreData as ScoreRow | null;

  // A transcript is required for persona generation
  const { data: transcriptRow } = await supabase
    .from("transcripts")
    .select("sim_id")
    .eq("sim_id", id)
    .maybeSingle();
  const hasTranscript = !!transcriptRow;

  const { data: existingPersona } = await supabase
    .from("personas")
    .select("slug, name")
    .eq("source_sim_id", id)
    .eq("owner_id", user.id)
    .maybeSingle();

  const dur =
    typeof sim.duration_seconds === "number" && sim.duration_seconds > 0
      ? `${Math.floor(sim.duration_seconds / 60)}m ${sim.duration_seconds % 60}s`
      : null;

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Results</h1>
          <p className="text-neutral-400 text-sm mt-1">
            {persona?.name ?? "Practice call"}
            {dur ? ` · ${dur}` : ""}
          </p>
        </div>
        <Link href="/home" className="text-sm text-neutral-400 hover:text-white">
          ← Back to practice
        </Link>
      </div>

      {!score ? (
        <PendingScore />
      ) : (
        <>
          <DealScoreCard score={score.deal_score} />
          <PhaseCoverage phases={score.phase_coverage} />
          <Signals signals={score.signals} />
          <DealSummary summary={score.deal_summary} />
          <FixNextTime items={score.fix_next_time} />
        </>
      )}

      {hasTranscript && (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-6">
          <h2 className="font-medium tracking-tight">Train against this prospect again</h2>
          <p className="text-sm text-neutral-400 mt-1">
            Generate a custom practice persona from this call. The next time you face this archetype, you&apos;ll be ready.
          </p>
          <div className="mt-4">
            <GeneratePersonaButton
              simId={id}
              alreadyGenerated={!!existingPersona}
              generatedSlug={(existingPersona as { slug: string; name: string } | null)?.slug ?? null}
              generatedName={(existingPersona as { slug: string; name: string } | null)?.name ?? null}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function PendingScore() {
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-8 text-center">
      <p className="text-sm text-neutral-300">Scoring this call…</p>
      <p className="text-xs text-neutral-500 mt-2">
        Refresh in a moment. If this persists, the transcript may be empty (call ended too quickly).
      </p>
    </div>
  );
}

function DealScoreCard({ score }: { score: { score: number; rationale: string } }) {
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-6 flex items-center gap-6">
      <div className="text-5xl font-semibold tabular-nums">{score.score}</div>
      <div>
        <div className="text-xs uppercase tracking-wider text-neutral-500">Deal score</div>
        <p className="text-sm text-neutral-300 mt-1">{score.rationale}</p>
      </div>
    </div>
  );
}

function PhaseCoverage({
  phases,
}: {
  phases: Record<string, { score: number; notes: string }>;
}) {
  const labels: Record<string, string> = {
    phase1_open: "1. Open",
    phase2_process: "2. Process map",
    phase3_quantify: "3. Quantify",
    phase4_decision: "4. Decision & timeline",
  };
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-6">
      <h2 className="font-medium tracking-tight">Phase coverage</h2>
      <div className="mt-4 space-y-3">
        {Object.entries(labels).map(([key, label]) => {
          const phase = phases?.[key];
          const s = phase?.score ?? 0;
          return (
            <div key={key} className="flex items-start gap-4">
              <div className="text-sm w-44 shrink-0 text-neutral-300">{label}</div>
              <div className="flex-1">
                <div className="h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500"
                    style={{ width: `${(s / 10) * 100}%` }}
                  />
                </div>
                <p className="text-xs text-neutral-500 mt-1.5">{phase?.notes ?? "—"}</p>
              </div>
              <div className="text-sm tabular-nums w-8 text-right text-neutral-300">{s}/10</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Signals({
  signals,
}: {
  signals: { type: "buying" | "yellow" | "red"; quote: string; acknowledged: boolean }[];
}) {
  if (!signals || signals.length === 0) return null;
  const dot: Record<string, string> = {
    buying: "bg-emerald-500",
    yellow: "bg-amber-400",
    red: "bg-red-500",
  };
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-6">
      <h2 className="font-medium tracking-tight">Signals heard</h2>
      <div className="mt-4 space-y-2">
        {signals.map((s, i) => (
          <div key={i} className="flex items-start gap-3 text-sm">
            <span className={`mt-1.5 h-2 w-2 rounded-full ${dot[s.type] ?? "bg-neutral-500"}`} />
            <div className="flex-1">
              <p className="text-neutral-200 italic">&ldquo;{s.quote}&rdquo;</p>
              <p
                className={`text-xs mt-1 ${
                  s.acknowledged ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {s.acknowledged ? "Acknowledged" : "Missed — coaching opportunity"}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DealSummary({ summary }: { summary: Record<string, string> }) {
  const labels: Record<string, string> = {
    company: "Company",
    contact: "Contact",
    pain: "Pain",
    process: "Process today",
    volume: "Volume",
    cost: "Cost",
    decision_maker: "Decision maker",
    timeline: "Timeline",
    budget_signals: "Budget",
    objections: "Objections",
    next_step: "Next step",
  };
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-6">
      <h2 className="font-medium tracking-tight">Deal summary</h2>
      <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        {Object.entries(labels).map(([key, label]) => (
          <div key={key}>
            <dt className="text-xs uppercase tracking-wider text-neutral-500">{label}</dt>
            <dd className="text-neutral-200 mt-0.5">{summary?.[key] || "—"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function FixNextTime({ items }: { items: string[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-6">
      <h2 className="font-medium tracking-tight">Fix next time</h2>
      <ol className="mt-4 space-y-2 text-sm text-neutral-200">
        {items.map((it, i) => (
          <li key={i} className="flex gap-3">
            <span className="text-neutral-500 tabular-nums">{i + 1}.</span>
            <span>{it}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
