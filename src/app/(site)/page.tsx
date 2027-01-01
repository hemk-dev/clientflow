import { Check, Minus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Relay } from "@/components/marketing/relay";
import { TwoSides } from "@/components/marketing/two-sides";
import { Button } from "@/components/ui/button";
import { can } from "@/components/marketing/role-rows";

export const metadata: Metadata = { alternates: { canonical: "/" } };
const gold = "bg-marigold text-pine hover:bg-[#f7c463]";
const INCLUDED: [string, string][] = [
  ["Clients", "Leads and clients with notes, calls, meetings and the whole history in one timeline."],
  ["Projects", "Budgets, dates, milestones, deliverables and a completion figure that updates itself."],
  ["Tasks", "A drag-and-drop board or a list, with subtasks, dependencies, estimates and time."],
  ["Files", "Images, PDFs, documents and ZIPs, kept by client and project, shared or team only."],
  ["Discussions", "Comments and mentions on projects, tasks and deliverables, in the app and by email."],
  ["Invoices", "Line items, tax, discounts, PDF, online payment, part payments and overdue reminders."],
  ["Team", "Five roles, permissions you can adjust for each person, workloads and hours."],
  ["Reports", "Revenue, outstanding money, profit by project and productivity, ready to download."],
];

export default function Home() {
  const ld = { "@context": "https://schema.org", "@type": "SoftwareApplication", name: "ClientFlow", applicationCategory: "BusinessApplication", operatingSystem: "Web", description: "Client and project management for freelancers and agencies, with a portal for every client." };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <section className="overflow-hidden bg-pine text-white"><div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-12 pb-20 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16 lg:pt-16 lg:pb-28">
        <div><h1 className="rise text-5xl leading-[1.02] font-semibold tracking-[-0.035em] sm:text-6xl xl:text-7xl">One project, two sides</h1><p className="rise mt-6 max-w-md text-lg leading-relaxed text-white/80 [animation-delay:70ms]">ClientFlow gives your team the full picture, and gives every client a portal where they can follow the work, approve it and pay for it.</p><div className="rise mt-8 flex flex-wrap gap-3 [animation-delay:130ms]"><Button asChild size="lg" className={gold}><Link href="/register">Start free</Link></Button><Button asChild size="lg" variant="ghost" className="text-white hover:bg-white/10 hover:text-white"><Link href="/pricing">See pricing</Link></Button></div></div>
        <div className="rise min-w-0 [animation-delay:190ms]"><TwoSides /></div>
      </div></section>

      <section id="how" className="mx-auto max-w-6xl px-4 py-20 sm:px-8 lg:py-28"><h2 className="mx-auto max-w-2xl text-4xl font-semibold tracking-[-0.03em] sm:text-5xl md:text-center">Work goes back and forth. Keep it in one place.</h2><Relay /></section>

      <section className="border-y bg-card"><div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-20 lg:py-28">
        <div><h2 className="text-4xl font-semibold tracking-[-0.03em]">Everyone sees what they should, and nothing else</h2><p className="mt-5 text-lg text-muted-foreground">Access is checked on the server for every page, file and change. Each workspace is kept apart in the database itself, so one agency cannot reach another agency&apos;s data.</p></div>
        <div className="overflow-x-auto"><table className="w-full text-[0.95rem]"><thead><tr className="border-b"><th className="py-3 pr-3 text-left font-semibold">Can they</th>{can.roles.map((r) => <th key={r} className="px-2 py-3 font-semibold">{r}</th>)}</tr></thead><tbody>{can.rows.map(([label, ...v]) => <tr key={label} className="border-b last:border-0"><th scope="row" className="py-3.5 pr-3 text-left font-normal">{label}</th>{v.map((ok, i) => <td key={i} className="px-2 text-center">{ok ? <Check className="mx-auto size-5 text-chart-1" aria-label="Yes" /> : <Minus className="mx-auto size-5 text-input" aria-label="No" />}</td>)}</tr>)}</tbody></table></div>
      </div></section>

      <section id="included" className="mx-auto max-w-7xl px-4 py-20 sm:px-8 lg:py-28"><h2 className="max-w-xl text-4xl font-semibold tracking-[-0.03em]">Included from the first day</h2><dl className="mt-10 grid gap-x-16 md:grid-cols-2">{INCLUDED.map(([t, d]) => <div key={t} className="grid gap-1 border-t py-6 sm:grid-cols-[9rem_1fr]"><dt className="font-display text-xl font-semibold">{t}</dt><dd className="text-muted-foreground">{d}</dd></div>)}</dl></section>

      <section className="bg-marigold text-pine"><div className="mx-auto flex max-w-7xl flex-col items-start gap-8 px-4 py-16 sm:px-8 md:flex-row md:items-center md:justify-between lg:py-20"><h2 className="max-w-2xl text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">Invite your first client this afternoon</h2><Button asChild size="lg" className="bg-pine text-white hover:bg-pine-soft"><Link href="/register">Start free</Link></Button></div></section>
    </>
  );
}
