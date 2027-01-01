import type { NextConfig } from "next";

const s3 = process.env.S3_ENDPOINT ? new URL(process.env.S3_ENDPOINT).origin : process.env.S3_BUCKET ? `https://${process.env.S3_BUCKET}.s3.${process.env.S3_REGION || "us-east-1"}.amazonaws.com` : "";
const dev = process.env.NODE_ENV !== "production";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://lh3.googleusercontent.com ${s3}`,
  "font-src 'self'",
  `connect-src 'self' ${s3} https://*.pusher.com wss://*.pusher.com${dev ? " ws:" : ""}`,
  `frame-src 'self' ${s3}`,
  "frame-ancestors 'self'", "base-uri 'self'", "object-src 'none'", "form-action 'self' https://accounts.google.com",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@react-pdf/renderer"],
  outputFileTracingIncludes: { "/api/orgs/[org]/invoices/[id]/pdf": ["./assets/fonts/*"] },
  async headers() {
    return [{
      source: "/((?!api/orgs/).*)",
      headers: [{ key: "Content-Security-Policy", value: csp }, { key: "X-Frame-Options", value: "SAMEORIGIN" }],
    }, {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
      ],
    }];
  },
};
export default nextConfig;
