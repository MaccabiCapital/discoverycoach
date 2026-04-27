import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe/server";
import { admin } from "@/lib/supabase/admin";
import { planByPriceId } from "@/lib/billing/plans";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const sig = req.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!sig || !secret) {
    return NextResponse.json({ error: "missing signature or secret" }, { status: 400 });
  }

  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(body, sig, secret);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `signature: ${msg}` }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        await syncSubscription(event);
        break;
      }
      default:
        break;
    }
  } catch (err) {
    console.error(`[stripe webhook] ${event.type} failed`, err);
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

async function syncSubscription(event: Stripe.Event) {
  let customerId: string | null = null;
  let subscription: Stripe.Subscription | null = null;

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    customerId = typeof session.customer === "string" ? session.customer : null;
    if (typeof session.subscription === "string") {
      subscription = await stripe().subscriptions.retrieve(session.subscription);
    }
  } else {
    subscription = event.data.object as Stripe.Subscription;
    customerId = typeof subscription.customer === "string" ? subscription.customer : null;
  }

  if (!customerId) return;

  const sb = admin();
  const { data: profile } = await sb
    .from("profiles")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  if (!profile) {
    console.warn(`[stripe webhook] no profile found for customer ${customerId}`);
    return;
  }

  if (event.type === "customer.subscription.deleted" || subscription?.status === "canceled") {
    await sb
      .from("profiles")
      .update({ plan_tier: "free", stripe_subscription_id: null })
      .eq("id", profile.id);
    return;
  }

  if (!subscription) return;

  const priceId = subscription.items.data[0]?.price.id;
  const tier = planByPriceId(priceId);
  await sb
    .from("profiles")
    .update({
      plan_tier: tier,
      stripe_subscription_id: subscription.id,
    })
    .eq("id", profile.id);
}
