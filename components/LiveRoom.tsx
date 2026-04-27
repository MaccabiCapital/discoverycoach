"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Mode = "live" | "recap";
type State = "form" | "joining" | "in_call" | "ending" | "ended" | "error";

const COACH_INTERVAL_MS = 8000;

export default function LiveRoom() {
  const router = useRouter();
  const [state, setState] = useState<State>("form");
  const [error, setError] = useState<string | null>(null);

  const [meetingUrl, setMeetingUrl] = useState("");
  const [yourName, setYourName] = useState("");
  const [mode, setMode] = useState<Mode>("live");
  const [consent, setConsent] = useState(false);

  const simIdRef = useRef<string | null>(null);
  const coachIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inFlightRef = useRef(false);

  const [coachText, setCoachText] = useState("");
  const [coachLoading, setCoachLoading] = useState(false);
  const [turnCount, setTurnCount] = useState(0);

  useEffect(() => {
    return () => stopCoachLoop();
  }, []);

  const startCoachLoop = (simId: string) => {
    if (coachIntervalRef.current) return;
    coachIntervalRef.current = setInterval(async () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setCoachLoading(true);
      try {
        const res = await fetch("/api/live/coach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sim_id: simId, your_name: yourName }),
        });
        if (res.ok) {
          const j = (await res.json()) as { text?: string; turns?: number };
          if (j.text) setCoachText(j.text);
          if (typeof j.turns === "number") setTurnCount(j.turns);
        }
      } catch {
        // best effort
      } finally {
        inFlightRef.current = false;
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
    setError(null);
    if (!meetingUrl.trim()) {
      setError("Paste a meeting URL.");
      return;
    }
    if (!consent) {
      setError("Confirm you have consent to record this call.");
      return;
    }
    setState("joining");
    try {
      const res = await fetch("/api/live/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meeting_url: meetingUrl.trim(),
          mode,
          your_name: yourName.trim(),
        }),
      });
      if (res.status === 402) {
        router.push("/billing?status=cancel");
        return;
      }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `Start failed (${res.status})`);
      }
      const { sim_id } = (await res.json()) as { sim_id: string };
      simIdRef.current = sim_id;
      setState("in_call");
      if (mode === "live") startCoachLoop(sim_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setState("error");
    }
  };

  const end = async () => {
    setState("ending");
    stopCoachLoop();
    const id = simIdRef.current;
    if (!id) {
      setState("ended");
      return;
    }
    try {
      await fetch("/api/live/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sim_id: id, your_name: yourName.trim() }),
      });
    } catch {
      // best effort; user can still navigate to results
    }
    setState("ended");
    router.push(`/results/${id}`);
  };

  if (state === "form" || state === "error") {
    return (
      <div className="max-w-xl">
        <h1 className="text-2xl font-semibold tracking-tight">Coach a real call</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Paste a Zoom, Google Meet, or Teams link. Our bot joins as a participant — you may need to admit it from the waiting room.
        </p>

        <div className="mt-8 space-y-5">
          <Field label="Meeting URL" hint="The full join link.">
            <input
              type="url"
              value={meetingUrl}
              onChange={(e) => setMeetingUrl(e.target.value)}
              placeholder="https://us02web.zoom.us/j/85123..."
              className="w-full rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-neutral-600"
            />
          </Field>

          <Field
            label="Your name in the meeting"
            hint="So the coach knows which speaker is you (case-insensitive match)."
          >
            <input
              type="text"
              value={yourName}
              onChange={(e) => setYourName(e.target.value)}
              placeholder="Arthur Smelyansky"
              className="w-full rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-neutral-600"
            />
          </Field>

          <Field label="Mode">
            <div className="flex gap-2">
              <ModeOption value="live" current={mode} onPick={setMode}>
                <div className="font-medium">Live coach</div>
                <div className="text-xs text-neutral-500 mt-0.5">Sidebar whispers next-best-question + signals during the call.</div>
              </ModeOption>
              <ModeOption value="recap" current={mode} onPick={setMode}>
                <div className="font-medium">Recap only</div>
                <div className="text-xs text-neutral-500 mt-0.5">No sidebar. Just score me after the call.</div>
              </ModeOption>
            </div>
          </Field>

          <label className="flex items-start gap-3 text-sm text-neutral-300">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I have legal consent to record and transcribe this call. The bot will appear as a meeting participant and may announce itself.
            </span>
          </label>

          {error && (
            <div className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <button
            onClick={start}
            className="rounded-lg bg-white text-neutral-950 px-4 py-2 text-sm font-medium hover:bg-neutral-200 transition"
          >
            Send the bot in
          </button>
        </div>
      </div>
    );
  }

  // joining / in_call / ending / ended
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6 min-h-[60vh] flex flex-col">
        <div className="flex items-baseline justify-between">
          <div>
            <h2 className="font-medium tracking-tight">{mode === "live" ? "Live coach" : "Recap only"}</h2>
            <p className="text-xs text-neutral-500 mt-0.5 break-all">{meetingUrl}</p>
          </div>
          <span
            className={`text-[11px] px-2 py-1 rounded-full ${
              state === "joining"
                ? "bg-amber-900/40 text-amber-200"
                : state === "in_call"
                  ? "bg-emerald-900/40 text-emerald-200"
                  : state === "ending"
                    ? "bg-amber-900/40 text-amber-200"
                    : "bg-neutral-800 text-neutral-400"
            }`}
          >
            {state === "joining"
              ? "Joining…"
              : state === "in_call"
                ? "In call"
                : state === "ending"
                  ? "Ending…"
                  : "Ended"}
          </span>
        </div>

        <div className="flex-1 mt-6 text-sm text-neutral-400 leading-relaxed">
          {state === "joining" && <p>Bot is dialing into the meeting. Admit it from the waiting room if prompted.</p>}
          {state === "in_call" && (
            <>
              <p>
                Bot is in the meeting. {mode === "live" ? "Glance at the sidebar every few seconds." : "We&apos;ll score you after you click End."}
              </p>
              {turnCount > 0 && (
                <p className="text-xs text-neutral-600 mt-2">
                  {turnCount} turns transcribed so far.
                </p>
              )}
            </>
          )}
          {state === "ending" && <p>Pulling the bot, fetching transcript, scoring…</p>}
        </div>

        <div className="pt-6 border-t border-neutral-800">
          <button
            onClick={end}
            disabled={state !== "in_call"}
            className="rounded-lg bg-red-600 text-white px-4 py-2 text-sm font-medium hover:bg-red-500 disabled:opacity-50 transition"
          >
            {state === "ending" ? "Wrapping up…" : "End coaching"}
          </button>
        </div>
      </section>

      <aside className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 lg:sticky lg:top-20 self-start min-h-[200px]">
        <div className="flex items-center justify-between">
          <div className="text-xs uppercase tracking-wider text-neutral-500">Live coach</div>
          {coachLoading && (
            <div className="text-[10px] text-neutral-500 animate-pulse">thinking…</div>
          )}
        </div>
        {mode === "recap" ? (
          <p className="text-sm text-neutral-500 mt-3 leading-relaxed">
            Recap mode — no live sidebar. You&apos;ll get a full scored breakdown after the call.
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

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm text-neutral-300">{label}</span>
      {hint && <span className="block text-xs text-neutral-500 mt-1">{hint}</span>}
      <div className="mt-2">{children}</div>
    </label>
  );
}

function ModeOption({
  value,
  current,
  onPick,
  children,
}: {
  value: Mode;
  current: Mode;
  onPick: (m: Mode) => void;
  children: React.ReactNode;
}) {
  const active = current === value;
  return (
    <button
      type="button"
      onClick={() => onPick(value)}
      className={`flex-1 text-left rounded-lg border px-3 py-3 text-sm transition ${
        active
          ? "border-white bg-white text-neutral-950"
          : "border-neutral-800 bg-neutral-900 text-neutral-200 hover:border-neutral-700"
      }`}
    >
      {children}
    </button>
  );
}
