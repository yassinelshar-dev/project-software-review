import { loadStripe, type Stripe } from "@stripe/stripe-js";

/**
 * The Stripe publishable key (pk_test_...) from frontend/.env.local.
 * Publishable keys are meant for the browser; the SECRET key (sk_test_...)
 * only ever lives in backend/.env. Written out literally so Next.js inlines it.
 */
export const STRIPE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

let stripePromise: Promise<Stripe | null> | null = null;

/** Loads Stripe.js once for the whole app (null when the key is missing). */
export function getStripe(): Promise<Stripe | null> | null {
  if (!STRIPE_PUBLISHABLE_KEY.startsWith("pk_")) return null;
  stripePromise ??= loadStripe(STRIPE_PUBLISHABLE_KEY);
  return stripePromise;
}
