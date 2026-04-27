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

export default function PracticeRoom({ persona }: { persona: Persona }) {
  const router = useRouter();
  const clientRef = useRef<RetellWebClient | null>(null);
  const simIdRef = useRef<string | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const [state, setState] = useState<CallState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [agentTalking, setAgentTalking] = useState(false);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clientRef.current?.stopCall();
    };
  }, []);

  const start = async () => {
    setState("starting");
    setError(null);
    setTranscript([]);

    try {
      const res = await fetch("/api/practice/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persona_slug: persona.slug }),
      });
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

      client.on("call_started", () => setState("live"));
      client.on("call_ended", () => {
        setState("ended");
        endSim();
      });
      client.on("agent_start_talking", () => setAgentTalking(true));
      client.on("agent_stop_talking", () => setAgentTalking(false));
      client.on(
        "update",
        (update: { transcript?: { role: "agent" | "user"; content: string }[] }) => {
          if (update.transcript) setTranscript([...update.transcript]);
        },
      );
      client.on("error", (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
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
    await clientRef.current?.stopCall();
    // call_ended event will fire and trigger endSim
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
      // best-effort; webhook will reconcile in v0.next
    }
  };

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
                When you click Start, your mic will activate and {firstName(persona.name)} will pick up.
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
                {t.role === "user" ? "You" : firstName(persona.name)}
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
          {state === "idle" || state === "ended" || state === "error" ? (
            <button
              onClick={start}
              className="rounded-lg bg-white text-neutral-950 px-4 py-2 text-sm font-medium hover:bg-neutral-200 transition"
            >
              {state === "ended" ? "Start another sim" : "Start"}
            </button>
          ) : (
            <button
              onClick={stop}
              disabled={state !== "live"}
              className="rounded-lg bg-red-600 text-white px-4 py-2 text-sm font-medium hover:bg-red-500 disabled:opacity-50 transition"
            >
              {state === "ending" ? "Ending…" : "End call"}
            </button>
          )}

          {state === "ended" && (
            <button
              onClick={() => router.push("/history")}
              className="text-sm text-neutral-400 hover:text-neutral-100"
            >
              View history →
            </button>
          )}
        </footer>
      </section>

      <aside className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 lg:sticky lg:top-20 self-start">
        <div className="text-xs uppercase tracking-wider text-neutral-500">Live coach</div>
        <p className="text-sm text-neutral-400 mt-3 leading-relaxed">
          The live sidebar coach lights up here once the call is going. Wiring it in next commit — for now you can run the call and review the transcript.
        </p>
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
  return (
    <span className={`text-[11px] px-2 py-1 rounded-full ${m.cls}`}>{m.label}</span>
  );
}
