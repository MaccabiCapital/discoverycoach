import { admin } from "@/lib/supabase/admin";
import { PLANS, type PlanTier } from "./plans";

export type UsageGate =
  | { ok: true; tier: PlanTier; usedThisMonth: number; limit: number }
  | { ok: false; reason: "over_limit"; tier: PlanTier; usedThisMonth: number; limit: number };

export async function checkAndCountUsage(userId: string): Promise<UsageGate> {
  const sb = admin();

  const { data: profile } = await sb
    .from("profiles")
    .select("plan_tier")
    .eq("id", userId)
    .maybeSingle();
  const tier: PlanTier = ((profile?.plan_tier as string) || "free") as PlanTier;
  const limit = PLANS[tier]?.monthlyLimit ?? PLANS.free.monthlyLimit;

  if (limit === Infinity) {
    return { ok: true, tier, usedThisMonth: 0, limit };
  }

  const startOfMonth = new Date();
  startOfMonth.setUTCDate(1);
  startOfMonth.setUTCHours(0, 0, 0, 0);

  const { count } = await sb
    .from("sims")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", startOfMonth.toISOString());

  const used = count ?? 0;
  if (used >= limit) {
    return { ok: false, reason: "over_limit", tier, usedThisMonth: used, limit };
  }
  return { ok: true, tier, usedThisMonth: used, limit };
}
