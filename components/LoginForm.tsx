"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    const trimmed = email.trim();
    if (!trimmed) {
      setError("Enter your email.");
      setBusy(false);
      return;
    }

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmed,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setError(error.message);
      } else {
        setSent(trimmed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4 text-sm">
        <div className="font-medium">Check your email.</div>
        <div className="text-neutral-400 mt-1">
          We sent a magic link to <span className="text-neutral-200">{sent}</span>.
        </div>
        <div className="text-xs text-neutral-500 mt-3">
          Open the link in <em>this same browser session</em> — the verifier cookie lives here.
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        <span className="text-sm text-neutral-300">Email</span>
        <input
          type="email"
          name="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          className="mt-1 w-full rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-neutral-600"
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-lg bg-white text-neutral-950 py-2 text-sm font-medium hover:bg-neutral-200 transition disabled:opacity-50"
      >
        {busy ? "Sending…" : "Send magic link"}
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </form>
  );
}
