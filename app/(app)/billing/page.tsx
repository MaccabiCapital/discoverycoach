import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PLANS, type PlanTier } from "@/lib/billing/plans";
import BillingActions from "@/components/BillingActions";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan_tier, stripe_customer_id")
    .eq("id", user.id)
    .maybeSingle();
  const currentTier: PlanTier = ((profile?.plan_tier as string) || "free") as PlanTier;
  const hasCustomer = !!profile?.stripe_customer_id;

  // Count this month's usage server-side
  const startOfMonth = new Date();
  startOfMonth.setUTCDate(1);
  startOfMonth.setUTCHours(0, 0, 0, 0);
  const { count } = await supabase
    .from("sims")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", startOfMonth.toISOString());
  const usedThisMonth = count ?? 0;

  const limit = PLANS[currentTier].monthlyLimit;
  const limitLabel = limit === Infinity ? "unlimited" : `${limit}`;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Billing</h1>
        <p className="text-neutral-400 text-sm mt-1">
          You&apos;re on <span className="text-neutral-200">{PLANS[currentTier].name}</span>.
          Used {usedThisMonth} of {limitLabel} calls this month.
        </p>
      </div>

      {sp.status === "success" && (
        <div className="rounded-lg border border-emerald-900 bg-emerald-950/40 p-3 text-sm text-emerald-200">
          Subscription updated. It can take a few seconds for your plan to reflect.
        </div>
      )}
      {sp.status === "cancel" && (
        <div className="rounded-lg border border-amber-900 bg-amber-950/40 p-3 text-sm text-amber-200">
          Checkout cancelled. No charge made.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {(["free", "basic", "pro"] as PlanTier[]).map((t) => {
          const plan = PLANS[t];
          const isCurrent = t === currentTier;
          const priceMissing = t !== "free" && !plan.priceId;
          return (
            <div
              key={t}
              className={`rounded-xl border p-5 flex flex-col ${
                isCurrent
                  ? "border-white bg-neutral-900"
                  : "border-neutral-800 bg-neutral-900"
              }`}
            >
              <div className="flex items-baseline justify-between">
                <h2 className="font-medium tracking-tight">{plan.name}</h2>
                <span className="text-sm tabular-nums text-neutral-300">{plan.priceLabel}<span className="text-xs text-neutral-500">/mo</span></span>
              </div>
              <p className="text-xs text-neutral-400 mt-2 leading-relaxed flex-1">{plan.blurb}</p>
              <div className="mt-4">
                {isCurrent ? (
                  <div className="text-xs text-neutral-500">Current plan</div>
                ) : priceMissing ? (
                  <div className="text-xs text-amber-400">Price ID not configured</div>
                ) : t === "free" ? (
                  <div className="text-xs text-neutral-500">Default for new accounts</div>
                ) : (
                  <BillingActions kind="checkout" tier={t} label={`Upgrade to ${plan.name}`} />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {hasCustomer && (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-5">
          <h2 className="font-medium tracking-tight">Manage subscription</h2>
          <p className="text-sm text-neutral-400 mt-1">
            Update payment method, change plan, or cancel via the Stripe portal.
          </p>
          <div className="mt-4">
            <BillingActions kind="portal" label="Open Stripe portal" />
          </div>
        </div>
      )}
    </div>
  );
}
