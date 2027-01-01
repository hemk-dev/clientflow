import Link from "next/link";
import { ActionButton } from "@/components/forms/actions";
import { verifyEmail } from "@/server/actions/auth";
export const metadata = { title: "Confirm your email", referrer: "no-referrer" as const };
/** A button, because mail scanners open links and would use the token up. */
export default async function Verify({ searchParams }: PageProps<"/verify-email">) {
  const { token } = await searchParams;
  return <><h1 className="text-3xl font-semibold">Confirm your email</h1>{typeof token === "string" ? <><p className="mt-2 mb-7 text-muted-foreground">One click and your account is ready.</p><ActionButton size="lg" className="w-full" action={verifyEmail.bind(null, { token })}>Confirm email</ActionButton></> : <p className="mt-3 text-muted-foreground">This link is incomplete. <Link href="/login" className="link">Sign in</Link> to get a new one.</p>}</>;
}
