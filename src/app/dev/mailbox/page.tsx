import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ago } from "@/lib/format";
import { prisma } from "@/server/db";
import { features } from "@/server/env";
export const metadata = { title: "Development mailbox", robots: { index: false } };
/** Stands in for an inbox until Resend is connected. Never available in production or next to real email. */
export default async function Mailbox({ searchParams }: PageProps<"/dev/mailbox">) {
  await connection();
  if (!features.devMailbox()) notFound();
  const { id } = await searchParams, mails = await prisma.emailLog.findMany({ orderBy: { createdAt: "desc" }, take: 60 }), open = mails.find((m) => m.id === id) ?? mails[0];
  return <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[20rem_minmax(0,1fr)]"><div><h1 className="text-2xl font-semibold">Development mailbox</h1><p className="mt-2 mb-4 text-muted-foreground">Emails the app would have sent. Add RESEND_API_KEY to deliver them.</p><ul className="panel max-h-[70vh] divide-y overflow-y-auto">{mails.map((m) => <li key={m.id}><Link href={`?id=${m.id}`} className={`block px-4 py-3 ${m.id === open?.id ? "bg-secondary" : "hover:bg-muted"}`}><span className="block font-semibold">{m.subject}</span><span className="block truncate text-sm text-muted-foreground">{m.to}, {ago(m.createdAt)}</span></Link></li>)}{!mails.length && <li className="p-4 text-muted-foreground">No emails yet.</li>}</ul></div>{open?.html && <iframe title={open.subject} srcDoc={open.html.replace("<html>", '<html><head><base target="_top"></head>')} sandbox="allow-top-navigation-by-user-activation" className="panel h-[80vh] w-full bg-white" />}</main>;
}
