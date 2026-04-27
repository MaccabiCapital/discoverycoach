export type PlanTier = "free" | "basic" | "pro";

export type Plan = {
  tier: PlanTier;
  name: string;
  priceLabel: string;
  monthlyLimit: number; // Infinity for pro
  priceId?: string;
  blurb: string;
};

export const PLANS: Record<PlanTier, Plan> = {
  free: {
    tier: "free",
    name: "Free",
    priceLabel: "$0",
    monthlyLimit: 3,
    blurb: "3 calls per month. Practice + live + recap.",
  },
  basic: {
    tier: "basic",
    name: "Basic",
    priceLabel: "$49",
    monthlyLimit: 30,
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_BASIC,
    blurb: "30 calls per month. For solo founders and operators.",
  },
  pro: {
    tier: "pro",
    name: "Pro",
    priceLabel: "$99",
    monthlyLimit: Infinity,
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_PRO,
    blurb: "Unlimited calls. For agency owners and heavy users.",
  },
};

export function planByPriceId(priceId: string | null | undefined): PlanTier {
  if (!priceId) return "free";
  if (PLANS.basic.priceId === priceId) return "basic";
  if (PLANS.pro.priceId === priceId) return "pro";
  return "free";
}

export function planLabel(tier: PlanTier): string {
  return PLANS[tier].name;
}
