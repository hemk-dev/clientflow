import "dotenv/config";
import { testUrl } from "./url";
Object.assign(process.env, { DATABASE_URL: testUrl(), AUTH_SECRET: "test-secret-test-secret-test-secret", NEXT_PUBLIC_APP_URL: "http://localhost:3000", ENABLE_DEV_MAILBOX: "true", STRIPE_SECRET_KEY: "sk_test_placeholder", STRIPE_WEBHOOK_SECRET: "whsec_platform", STRIPE_CONNECT_WEBHOOK_SECRET: "whsec_connect" });
// Nothing in a test may reach a real service, whatever the developer keeps in .env.
for (const k of ["RESEND_API_KEY", "S3_BUCKET", "PUSHER_APP_ID", "INNGEST_EVENT_KEY", "INNGEST_DEV", "VERCEL", "VERCEL_ENV"]) delete process.env[k];
