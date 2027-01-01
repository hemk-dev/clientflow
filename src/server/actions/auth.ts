"use server";
import { z } from "zod";
import { AuthError, CredentialsSignin } from "next-auth";
import { safeNext } from "@/lib/utils";
import { emailOnlySchema, loginSchema, registerSchema, resetSchema } from "@/lib/validation";
import { publicAction } from "../action";
import { signIn, signOut } from "../auth";
import { AppError } from "../errors";
import * as accounts from "../services/accounts";

export const register = publicAction(registerSchema, accounts.register);
export const resendVerification = publicAction(emailOnlySchema, accounts.resendVerification);
export const verifyEmail = publicAction(z.object({ token: z.string().max(200) }), async ({ token }) => {
  if (!(await accounts.verifyEmail(token))) throw new AppError("INVALID", "This link has expired or was already used. Sign in to get a new one.");
  return { href: "/login?verified=1" };
});
export const requestReset = publicAction(emailOnlySchema, accounts.requestReset);
export const resetPassword = publicAction(resetSchema, accounts.resetPassword);

export const login = publicAction(loginSchema, async ({ email, password, next }) => {
  try { await signIn("credentials", { email, password, redirect: false }); } catch (e) {
    if (e instanceof CredentialsSignin && e.code === "unverified") throw new AppError("FORBIDDEN", "Confirm your email address first. Check your inbox for the link.", { email: "unverified" });
    if (e instanceof CredentialsSignin && e.code === "throttled") throw new AppError("RATE_LIMITED", "Too many attempts. Wait 15 minutes and try again.");
    if (e instanceof AuthError) throw new AppError("INVALID", "That email and password do not match.");
    throw e;
  }
  return { href: safeNext(next) };
});

export async function googleSignIn(form: FormData) {
  await signIn("google", { redirectTo: safeNext(form.get("next")) });
}
export async function logout() {
  await signOut({ redirectTo: "/login" });
}
