import { CreditCard } from "lucide-react";
import { Bar, Panel, Status } from "@/components/app/bits";
import { BillingPlans } from "@/components/app/billing-plans";
import { ActionButton, ConfirmButton } from "@/components/forms/actions";
import { bytes, date, money, percent } from "@/lib/format";
import { SUBSCRIPTION_STATUS } from "@/lib/labels";
import { billingPortal, setCancel } from "@/server/actions/workspace";
import { requireStaff } from "@/server/context";
import { prisma } from "@/server/db";
import { features } from "@/server/env";
import { getEntitlement, getUsage, limitsOf } from "@/server/services/billing";

export const metadata = { title: "Plan and billing" };
export default async function BillingPage({ params, searchParams }: PageProps<"/app/[org]/settings/billing">) {
  const { org } = await params, ctx = await requireStaff(org, "billing:manage"), done = (await searchParams).done === "1";
  const [e, usage, plans, bills] = await Promise.all([getEntitlement(ctx.org.id), getUsage(ctx), prisma.plan.findMany({ where: { isPublic: true }, orderBy: { position: "asc" } }), ctx.db.subscriptionInvoice.findMany({ orderBy: { createdAt: "desc" }, take: 24 })]);
  const s = e.subscription, max = limitsOf(e.plan), paid = !!s?.stripeSubscriptionId && s.status !== "CANCELED" && s.status !== "INCOMPLETE";
  const line = e.lapsed && e.chosen?.key !== "free" ? `Your ${e.chosen?.name ?? ""} plan ended. Nothing was deleted, but the ${e.plan.name} limits apply.`
    : e.trialDaysLeft !== null ? `Your trial runs until ${date(s!.trialEndsAt)}. After that you move to the free plan unless you subscribe.`
    : s?.cancelAtPeriodEnd ? `Canceled. You keep this plan until ${date(s.currentPeriodEnd)}.` : paid ? `Renews on ${date(s!.currentPeriodEnd)}.` : "No card needed on this plan.";
  const rows = [["Team members", usage.members, max.members, String], ["Active clients", usage.clients, max.clients, String], ["Active projects", usage.projects, max.projects, String], ["Files", usage.storage, max.storage, bytes]] as const;
  return (
    <div className="space-y-6">
      {done && !paid && <p role="status" className="rounded-md bg-info-bg px-4 py-3 text-info">Payment received. Your plan updates as soon as Stripe confirms it, usually within a minute.</p>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={`${e.plan.name} plan`} action={s && !e.lapsed && <Status meta={SUBSCRIPTION_STATUS[s.status]} />}>
          <p>{line}</p>
          {s?.status === "PAST_DUE" && <p className="mt-3 rounded-md bg-bad-bg px-3.5 py-2.5 text-bad">Your last payment failed. Update your card to keep the plan.</p>}
          {features.stripe() && s?.stripeCustomerId && <div className="mt-5 flex flex-wrap gap-2"><ActionButton variant="outline" action={billingPortal.bind(null, org, {})}><CreditCard />Card and receipts</ActionButton>{paid && (s.cancelAtPeriodEnd ? <ActionButton action={setCancel.bind(null, org, { cancel: false })} success="Subscription resumed">Resume plan</ActionButton> : <ConfirmButton variant="ghost" action={setCancel.bind(null, org, { cancel: true })} success="Subscription canceled" title="Cancel your plan?" description={`You keep ${e.plan.name} until ${date(s.currentPeriodEnd)}. Nothing is deleted afterwards.`} confirm="Cancel plan">Cancel plan</ConfirmButton>)}</div>}
          {!features.stripe() && <p className="mt-4 rounded-md bg-muted px-3.5 py-2.5 text-sm text-muted-foreground">Paid plans need Stripe keys on this deployment.</p>}
        </Panel>
        <Panel title="Usage"><ul className="space-y-4">{rows.map(([label, used, limit, f]) => <li key={label}><div className="mb-1.5 flex justify-between"><span>{label}</span><span className="tabular-nums">{f(used)}{limit === null ? "" : ` of ${f(limit)}`}</span></div>{limit !== null && <Bar value={percent(used, limit)} label={label} tone={used > limit ? "bad" : used >= limit * 0.8 ? "warn" : "good"} />}</li>)}</ul></Panel>
      </div>
      <BillingPlans org={org} plans={plans} current={e.plan.key} currentCents={e.plan.monthlyCents} interval={s?.interval ?? "MONTH"} paid={paid} />
      <Panel title="Billing history" flush>{bills.length ? <table className="tbl"><thead><tr><th>Date</th><th>Number</th><th>Status</th><th className="num">Amount</th><th /></tr></thead><tbody>{bills.map((b) => <tr key={b.id}><td>{date(b.createdAt)}</td><td>{b.number ?? "—"}</td><td><Status meta={b.status === "paid" ? { label: "Paid", tone: "good" } : { label: b.status === "open" ? "Open" : b.status, tone: "warn" }} /></td><td className="num">{money(b.amountCents, b.currency)}</td><td className="num">{b.pdfUrl && <a className="link" href={b.pdfUrl}>PDF</a>}</td></tr>)}</tbody></table> : <p className="p-5 text-muted-foreground">Receipts for your plan will be listed here.</p>}</Panel>
    </div>
  );
}
