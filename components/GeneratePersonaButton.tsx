"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function GeneratePersonaButton({
  simId,
  alreadyGenerated,
  generatedSlug,
  generatedName,
}: {
  simId: string;
  alreadyGenerated: boolean;
  generatedSlug?: string | null;
  generatedName?: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ slug: string; name: string } | null>(
    alreadyGenerated && generatedSlug && generatedName
      ? { slug: generatedSlug, name: generatedName }
      : null,
  );

  const onClick = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/personas/from-transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sim_id: simId }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `Generation failed (${res.status})`);
      }
      const j = (await res.json()) as {
        persona: { slug: string; name: string };
      };
      setDone(j.persona);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <a
        href={`/practice/${done.slug}`}
        className="inline-flex items-center gap-2 rounded-lg bg-white text-neutral-950 px-3 py-1.5 text-sm font-medium hover:bg-neutral-200 transition"
      >
        Practice against {done.name} →
      </a>
    );
  }

  return (
    <div>
      <button
        onClick={onClick}
        disabled={busy}
        className="rounded-lg border border-neutral-700 text-neutral-100 px-3 py-1.5 text-sm font-medium hover:bg-neutral-800 disabled:opacity-50 transition"
      >
        {busy ? "Generating persona…" : "Generate persona from this call"}
      </button>
      {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
    </div>
  );
}
