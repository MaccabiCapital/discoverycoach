"use client";

import { useState } from "react";
import type { PlanTier } from "@/lib/billing/plans";

type Props =
  | { kind: "checkout"; tier: PlanTier; label: string }
  | { kind: "portal"; label: string };

export default function BillingActions(props: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onClick = async () => {
    setBusy(true);
    setError(null);
    try {
      const path = props.kind === "checkout" ? "/api/billing/checkout" : "/api/billing/portal";
      const body = props.kind === "checkout" ? { tier: props.tier } : {};
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `Request failed (${res.status})`);
      }
      const { url } = (await res.json()) as { url?: string };
      if (url) window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button
        onClick={onClick}
        disabled={busy}
        className={`rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 ${
          props.kind === "checkout"
            ? "bg-white text-neutral-950 hover:bg-neutral-200"
            : "border border-neutral-700 text-neutral-200 hover:bg-neutral-800"
        }`}
      >
        {busy ? "Loading…" : props.label}
      </button>
      {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
    </div>
  );
}
