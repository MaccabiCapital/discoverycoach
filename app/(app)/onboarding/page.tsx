import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { savePlaybook } from "./actions";

export default async function OnboardingPage() {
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

  const obj = playbook?.top_objections ?? [];

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">Your playbook</h1>
      <p className="text-neutral-400 text-sm mt-1">
        Tell the prospects who you are and what you sell. They&apos;ll use this to push back realistically.
      </p>

      <form action={savePlaybook} className="mt-8 space-y-6">
        <Field
          label="What are you selling?"
          hint="One or two sentences. Plain English."
          name="offer"
          rows={3}
          defaultValue={playbook?.offer ?? ""}
          placeholder="A 24/7 AI receptionist for dental practices that books appointments and answers patient questions."
          required
        />
        <Field
          label="Who do you sell to?"
          hint="Job title, company size, industry."
          name="icp"
          rows={3}
          defaultValue={playbook?.icp ?? ""}
          placeholder="COOs of multi-location dental groups, 5-50 practices."
          required
        />
        <div>
          <div className="text-sm text-neutral-300">Top 5 objections you keep hearing</div>
          <div className="text-xs text-neutral-500 mt-1">Optional, but the prospects will use these against you.</div>
          <div className="mt-3 space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <input
                key={i}
                name={`obj${i + 1}`}
                defaultValue={obj[i] ?? ""}
                placeholder={`Objection ${i + 1}`}
                className="w-full rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-neutral-600"
              />
            ))}
          </div>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-white text-neutral-950 px-4 py-2 text-sm font-medium hover:bg-neutral-200 transition"
        >
          Save playbook
        </button>
      </form>
    </div>
  );
}

function Field({
  label,
  hint,
  name,
  rows = 3,
  defaultValue,
  placeholder,
  required,
}: {
  label: string;
  hint?: string;
  name: string;
  rows?: number;
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="text-sm text-neutral-300">{label}</span>
      {hint && <span className="block text-xs text-neutral-500 mt-1">{hint}</span>}
      <textarea
        name={name}
        rows={rows}
        defaultValue={defaultValue}
        placeholder={placeholder}
        required={required}
        className="mt-2 w-full rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-neutral-600 resize-none"
      />
    </label>
  );
}
