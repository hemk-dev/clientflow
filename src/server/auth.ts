import "server-only";
import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { headers } from "next/headers";
import { loginSchema } from "@/lib/validation";
import { prisma } from "./db";
import { features } from "./env";
import { log } from "./logger";
import { verifyPassword } from "./password";
import { clientIp, hitLimit } from "./rate-limit";

const SESSION_DAYS = 30;
class Unverified extends CredentialsSignin { code = "unverified"; }
class Throttled extends CredentialsSignin { code = "throttled"; }

export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  adapter: PrismaAdapter(prisma as never),
  session: { strategy: "jwt" as const, maxAge: SESSION_DAYS * 86_400 },
  trustHost: true,
  // A wrong password is not a fault. Everything else is logged.
  logger: { error(error: Error) { if (!(error instanceof CredentialsSignin)) log.error("auth", { error }); } },
  pages: { signIn: "/login", error: "/login" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        const ip = await clientIp();
        if (await hitLimit(`login:ip:${ip}`, 50, 900) || await hitLimit(`login:${email}:${ip}`, 8, 900)) throw new Throttled();
        const user = await prisma.user.findUnique({ where: { email } });
        const ok = await verifyPassword(password, user?.passwordHash);
        if (!user || !ok || user.disabledAt) return null;
        if (!user.emailVerified) throw new Unverified();
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
    // An existing password account is not linked to Google by matching email alone;
    // Auth.js returns OAuthAccountNotLinked and the login page explains it.
    ...(features.google() ? [Google({ clientId: process.env.AUTH_GOOGLE_ID, clientSecret: process.env.AUTH_GOOGLE_SECRET })] : []),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google" && !profile?.email_verified) return false;
      if (!user.id) return true;
      const row = await prisma.user.findUnique({ where: { id: user.id }, select: { disabledAt: true } });
      return !row?.disabledAt;
    },
    async jwt({ token, user }) {
      if (user?.id) {
        const s = await prisma.userSession.create({
          data: { userId: user.id, userAgent: (await headers()).get("user-agent")?.slice(0, 300), expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000) },
        });
        token.sub = user.id;
        token.sid = s.id;
      }
      return token;
    },
    session({ session, token }) {
      session.sid = token.sid as string | undefined;
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      // Only OAuth sign-ups come through here, and the provider has verified the address.
      await prisma.user.updateMany({ where: { id: user.id, emailVerified: null }, data: { emailVerified: new Date() } });
    },
    async signOut(message) {
      const sid = "token" in message ? message.token?.sid : undefined;
      if (typeof sid === "string") await prisma.userSession.deleteMany({ where: { id: sid } });
    },
  },
}));
