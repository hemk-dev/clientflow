import "server-only";
import { z } from "zod";

const blank = z.string().optional().transform((v) => v || undefined);
const schema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is missing. Add your Neon connection string to .env"),
  AUTH_SECRET: z.string().min(16, "AUTH_SECRET is missing. Generate one with: openssl rand -base64 32"),
  NEXT_PUBLIC_APP_URL: z.string().default("http://localhost:3000").transform((u) => u.replace(/\/+$/, "")),
  AUTH_GOOGLE_ID: blank, AUTH_GOOGLE_SECRET: blank,
  RESEND_API_KEY: blank, EMAIL_FROM: z.string().default("ClientFlow <onboarding@resend.dev>"), ENABLE_DEV_MAILBOX: blank,
  S3_BUCKET: blank, S3_REGION: z.string().default("us-east-1"), S3_ACCESS_KEY_ID: blank, S3_SECRET_ACCESS_KEY: blank, S3_ENDPOINT: blank,
  STRIPE_SECRET_KEY: blank, STRIPE_WEBHOOK_SECRET: blank, STRIPE_CONNECT_WEBHOOK_SECRET: blank,
  PUSHER_APP_ID: blank, PUSHER_SECRET: blank, NEXT_PUBLIC_PUSHER_KEY: blank, NEXT_PUBLIC_PUSHER_CLUSTER: z.string().default("us2"),
  INNGEST_EVENT_KEY: blank, INNGEST_DEV: blank, VERCEL_ENV: blank,
});

let cached: z.infer<typeof schema> | undefined;
/** Read lazily, so `next build` does not need production secrets. */
export function env() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) throw new Error(`Environment: ${parsed.error.issues.map((i) => i.message).join(" ")}`);
  return (cached = parsed.data);
}

export const features = {
  google: () => !!(env().AUTH_GOOGLE_ID && env().AUTH_GOOGLE_SECRET),
  email: () => !!env().RESEND_API_KEY,
  stripe: () => !!env().STRIPE_SECRET_KEY,
  realtime: () => !!(env().PUSHER_APP_ID && env().PUSHER_SECRET && env().NEXT_PUBLIC_PUSHER_KEY),
  inngest: () => !!(env().INNGEST_EVENT_KEY || env().INNGEST_DEV),
  s3: () => !!env().S3_BUCKET,
  /** The mailbox shows sign-in links, so it never opens on a production deployment or next to real email. */
  devMailbox: () => env().ENABLE_DEV_MAILBOX === "true" && !env().RESEND_API_KEY && env().VERCEL_ENV !== "production",
};
export const appUrl = (path = "") => `${env().NEXT_PUBLIC_APP_URL}${path}`;
