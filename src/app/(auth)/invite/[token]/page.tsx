import Link from "next/link";
import { ActionButton } from "@/components/forms/actions";
import { GoogleButton, LoginForm, RegisterForm } from "@/components/forms/auth-forms";
import { ROLE_LABELS } from "@/lib/permissions";
import { acceptInvitation } from "@/server/actions/account";
import { getSessionUser } from "@/server/context";
import { prisma } from "@/server/db";
import { features } from "@/server/env";
import { findInvitation } from "@/server/services/organizations";
import { logoutAction } from "../../suspended/sign-out";
export const metadata = { title: "Invitation", referrer: "no-referrer" as const };
export default async function Invite({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params, invite = await findInvitation(token), user = await getSessionUser(), next = `/invite/${token}`;
  if (!invite) return <><h1 className="text-3xl font-semibold">This invitation no longer works</h1><p className="mt-3 text-muted-foreground">It has expired, was withdrawn, or was already used. Ask the person who invited you for a new one.</p><Link href="/app" className="link mt-6 inline-block">Go to ClientFlow</Link></>;
  const head = <><h1 className="text-3xl font-semibold">Join {invite.organization.name}</h1><p className="mt-2 mb-7 text-muted-foreground">{invite.invitedBy?.name ?? invite.invitedBy?.email ?? "The team"} invited <strong className="text-foreground">{invite.email}</strong> {invite.role === "CLIENT" ? "to follow projects, approve work and see invoices in the client portal." : `to the team as ${ROLE_LABELS[invite.role].toLowerCase()}.`}</p></>;
  if (user?.email.toLowerCase() === invite.email) return <>{head}<ActionButton size="lg" className="w-full" action={acceptInvitation.bind(null, { token })}>Accept invitation</ActionButton></>;
  if (user) return <>{head}<p className="rounded-md bg-warn-bg px-3.5 py-2.5 text-warn">You are signed in as {user.email}. Sign out, then open this link again.</p><ActionButton className="mt-5" variant="outline" action={logoutAction}>Sign out</ActionButton></>;
  const exists = await prisma.user.count({ where: { email: invite.email } });
  return <>{head}{features.google() && <GoogleButton next={next} />}{exists ? <LoginForm next={next} email={invite.email} /> : <RegisterForm next={next} email={invite.email} inviteToken={token} />}</>;
}
