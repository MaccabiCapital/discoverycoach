import Stripe from "stripe";

let cached: Stripe | null = null;

export function stripe() {
  if (!cached) {
    cached = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      typescript: true,
    });
  }
  return cached;
}
