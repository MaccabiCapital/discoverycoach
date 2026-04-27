"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RetellWebClient } from "retell-client-js-sdk";

type Persona = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
};

type TranscriptTurn = { role: "agent" | "user"; content: string };

type CallState = "idle" | "starting" | "live" | "ending" | "ended" | "error";

const COACH_INTERVAL_MS = 6000;
const COACH_MIN_TURNS = 2;

export default function PracticeRoom({ persona }: { persona: Persona }) {
  const router = useRouter();
  const clientRef = useRef<RetellWebClient | null>(null);
  const simIdRef = useRef<string | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const transcriptRef = useRef<TranscriptTurn[]>([]);
  const coachIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const coachInFlightRef = useRef(false);
  const lastCoachLenRef = useRef(0);

  const [state, setState] = useState<CallState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [agentTalking, setAgentTalking] = useState(false);
  const [coachText, setCoachText] = useState<string>("");
  const [coachLoading, setCoachLoading] = useState(false);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript]);

  useEffect(() => {
    return () => {
      clientRef.current?.stopCall();
      stopCoachLoop();
    };
  }, []);

  const startCoachLoop = () => {
    if (coachIntervalRef.current) return;
    coachIntervalRef.current = setInterval(async () => {
      if (coachInFlightRef.current) return;
      const turns = transcriptRef.current;
      if (turns.length < COACH_MIN_TURNS) return;
      if (turns.length === lastCoachLenRef.current) return;
      const sim_id = simIdRef.current;
      if (!sim_id) return;

      coachInFlightRef.current = true;
      setCoachLoading(true);
      try {
        const res = await fetch("/api/practice/coach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sim_id, transcript: turns }),
        });
        if (res.ok) {
          const j = (await res.json()) as { text?: string };
          if (j.text) setCoachText(j.text);
          lastCoachLenRef.current = turns.length;
        }
      } catch {
        // best effort; loop continues
      } finally {
        coachInFlightRef.current = false;
        setCoachLoading(false);
      }
    }, COACH_INTERVAL_MS);
  };

  const stopCoachLoop = () => {
    if (coachIntervalRef.current) {
      clearInterval(coachIntervalRef.current);
      coachIntervalRef.current = null;
    }
  };

  const start = async () => {
    setState("starting");
    setError(null);
    setTranscript([]);
    transcriptRef.current = [];
    setCoachText("");
    lastCoachLenRef.current = 0;

    try {
      const res = await fetch("/api/practice/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persona_slug: persona.slug }),
      });
      if (res.status === 402) {
        router.push("/billing?status=cancel");
        return;
      }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `Start failed (${res.status})`);
      }
      const { access_token, sim_id } = (await res.json()) as {
        access_token: string;
        sim_id: string;
      };
      simIdRef.current = sim_id;

      const client = new RetellWebClient();
      clientRef.current = client;

      client.on("call_started", () => {
        setState("live");
        startCoachLoop();
      });
      client.on("call_ended", () => {
        stopCoachLoop();
        setState("ending");
        endSim();
      });
      client.on("agent_start_talking", () => setAgentTalking(true));
      client.on("agent_stop_talking", () => setAgentTalking(false));
      client.on(
        "update",
        (update: { transcript?: { role: "agent" | "user"; content: string }[] }) => {
          if (update.transcript) {
            transcriptRef.current = [...update.transcript];
            setTranscript(transcriptRef.current);
          }
        },
      );
      client.on("error", (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        stopCoachLoop();
        setState("error");
        endSim();
      });

      await client.startCall({ accessToken: access_token });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      setState("error");
    }
  };

  const stop = async () => {
    setState("ending");
    stopCoachLoop();
    await clientRef.current?.stopCall();
  };

  const endSim = async () => {
    if (!simIdRef.current) return;
    const id = simIdRef.current;
    simIdRef.current = null;
    try {
      await fetch("/api/practice/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sim_id: id }),
      });
    } catch {
      // best-effort
    }
    setState("ended");
    router.push(`/results/${id}`);
  };

  const prospectFirstName = firstName(persona.name);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900 overflow-hidden flex flex-col min-h-[60vh]">
        <header className="px-6 py-4 border-b border-neutral-800 flex items-baseline justify-between">
          <div>
            <h2 className="font-medium tracking-tight">{persona.name}</h2>
            <p className="text-xs text-neutral-500 mt-0.5">{persona.tagline}</p>
          </div>
          <StateBadge state={state} agentTalking={agentTalking} />
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-3">
          {state === "idle" && (
            <div className="text-sm text-neutral-400 leading-relaxed">
              <p>{persona.description}</p>
              <p className="mt-3 text-neutral-500">
                When you click Start, your mic will activate and {prospectFirstName} will pick up.
              </p>
            </div>
          )}

          {transcript.map((t, i) => (
            <div key={i} className={t.role === "user" ? "text-right" : ""}>
              <div
                className={
                  t.role === "user"
                    ? "inline-block max-w-[85%] rounded-2xl bg-white text-neutral-950 px-3.5 py-2 text-sm"
                    : "inline-block max-w-[85%] rounded-2xl bg-neutral-800 text-neutral-100 px-3.5 py-2 text-sm"
                }
              >
                {t.content}
              </div>
              <div className="text-[10px] text-neutral-600 mt-0.5">
                {t.role === "user" ? "You" : prospectFirstName}
              </div>
            </div>
          ))}

          {error && (
            <div className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">
              {error}
            </div>
          )}
          <div ref={transcriptEndRef} />
        </div>

        <footer className="px-6 py-4 border-t border-neutral-800 flex items-center gap-3">
          {state === "idle" || state === "error" ? (
            <button
              onClick={start}
              className="rounded-lg bg-white text-neutral-950 px-4 py-2 text-sm font-medium hover:bg-neutral-200 transition"
            >
              Start
            </button>
          ) : (
            <button
              onClick={stop}
              disabled={state !== "live"}
              className="rounded-lg bg-red-600 text-white px-4 py-2 text-sm font-medium hover:bg-red-500 disabled:opacity-50 transition"
            >
              {state === "ending" || state === "ended" ? "Wrapping up…" : "End call"}
            </button>
          )}
        </footer>
      </section>

      <aside className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 lg:sticky lg:top-20 self-start min-h-[200px]">
        <div className="flex items-center justify-between">
          <div className="text-xs uppercase tracking-wider text-neutral-500">Live coach</div>
          {coachLoading && (
            <div className="text-[10px] text-neutral-500 animate-pulse">thinking…</div>
          )}
        </div>
        {state === "idle" || state === "error" ? (
          <p className="text-sm text-neutral-400 mt-3 leading-relaxed">
            Once the call is going, you&apos;ll get the next-best question, signal flags, and a running deal summary here every few seconds.
          </p>
        ) : coachText ? (
          <pre className="text-sm text-neutral-200 mt-3 leading-relaxed whitespace-pre-wrap font-sans">
            {coachText}
          </pre>
        ) : (
          <p className="text-sm text-neutral-500 mt-3 leading-relaxed">
            Listening for the first exchange…
          </p>
        )}
      </aside>
    </div>
  );
}

function firstName(name: string) {
  return name.split(/[—\-—]/)[0].trim();
}

function StateBadge({ state, agentTalking }: { state: CallState; agentTalking: boolean }) {
  const map: Record<CallState, { label: string; cls: string }> = {
    idle: { label: "Ready", cls: "bg-neutral-800 text-neutral-300" },
    starting: { label: "Connecting…", cls: "bg-amber-900/40 text-amber-200" },
    live: {
      label: agentTalking ? "Speaking" : "Listening",
      cls: "bg-emerald-900/40 text-emerald-200",
    },
    ending: { label: "Ending…", cls: "bg-amber-900/40 text-amber-200" },
    ended: { label: "Ended", cls: "bg-neutral-800 text-neutral-400" },
    error: { label: "Error", cls: "bg-red-900/40 text-red-200" },
  };
  const m = map[state];
  return <span className={`text-[11px] px-2 py-1 rounded-full ${m.cls}`}>{m.label}</span>;
}
