import Link from "next/link";
import { ResetForm } from "@/components/forms/auth-forms";
export const metadata = { title: "Choose a new password", referrer: "no-referrer" as const };
export default async function Reset({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  return <><h1 className="mb-7 text-3xl font-semibold">Choose a new password</h1>{typeof token === "string" ? <ResetForm token={token} /> : <p className="text-muted-foreground">This link is incomplete. <Link href="/forgot-password" className="link">Ask for a new one</Link>.</p>}</>;
}
