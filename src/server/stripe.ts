import "server-only";
import Stripe from "stripe";
import { env } from "./env";
import { AppError } from "./errors";

let client: Stripe | undefined;
export function stripe() {
  const key = env().STRIPE_SECRET_KEY;
  if (!key) throw new AppError("NOT_CONFIGURED", "Online payments are not set up yet. Add the Stripe keys to this deployment.");
  return (client ??= new Stripe(key, { appInfo: { name: "ClientFlow" }, maxNetworkRetries: 2 }));
}
