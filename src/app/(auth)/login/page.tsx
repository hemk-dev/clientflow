import { redirect } from "next/navigation";
import { GoogleButton, LoginForm } from "@/components/forms/auth-forms";
import { safeNext } from "@/lib/utils";
import { getSessionUser } from "@/server/context";
import { features } from "@/server/env";
export const metadata = { title: "Sign in" };
export default async function Login({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams, next = typeof sp.next === "string" ? sp.next : undefined;
  if (await getSessionUser()) redirect(safeNext(next));
  const error = sp.error === "OAuthAccountNotLinked" ? "That email already has a password here. Sign in with the password instead." : sp.error ? "Google sign-in did not finish. Please try again." : null;
  const note = sp.verified ? "Your email is confirmed. Sign in to continue." : sp.reset ? "Your password is changed. Sign in with the new one." : null;
  return <><h1 className="mb-7 text-3xl font-semibold">Sign in</h1>{error && <p role="alert" className="mb-5 rounded-md bg-bad-bg px-3.5 py-2.5 text-bad">{error}</p>}{note && <p role="status" className="mb-5 rounded-md bg-good-bg px-3.5 py-2.5 text-good">{note}</p>}{features.google() && <GoogleButton next={next} />}<LoginForm next={next} /></>;
}
