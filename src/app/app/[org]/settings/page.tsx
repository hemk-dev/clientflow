import { redirect } from "next/navigation";
import { Panel, Status } from "@/components/app/bits";
import { ActionButton } from "@/components/forms/actions";
import { OrgForm } from "@/components/forms/org-form";
import { connectStripe } from "@/server/actions/workspace";
import { requireStaff } from "@/server/context";
import { features } from "@/server/env";
import { log } from "@/server/logger";
import { refreshStripeAccount } from "@/server/services/stripe-billing";

export const metadata = { title: "Settings" };
export default async function SettingsPage({ params, searchParams }: PageProps<"/app/[org]/settings">) {
  const { org } = await params, ctx = await requireStaff(org), o = ctx.org;
  if (!ctx.can("org:manage")) redirect(ctx.can("billing:manage") ? `/app/${org}/settings/billing` : ctx.can("audit:read") ? `/app/${org}/settings/audit` : `/app/${org}`);
  // Coming back from Stripe: ask it directly, because the webhook may still be on its way.
  const ready = (await searchParams).stripe ? await refreshStripeAccount(ctx).catch((error) => { log.warn("stripe account check failed", { error }); return o.stripeChargesEnabled; }) : o.stripeChargesEnabled;
  const s = (v: string | null) => v ?? "";
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
      <Panel title="Workspace"><OrgForm org={org} currencyLocked={(await ctx.db.invoice.count()) > 0} defaults={{ name: o.name, currency: o.currency as "USD", billingEmail: s(o.billingEmail), address: s(o.address), taxId: s(o.taxId), website: s(o.website), invoicePrefix: o.invoicePrefix, defaultTax: o.defaultTaxBps ? String(o.defaultTaxBps / 100) : "", paymentTermsDays: o.paymentTermsDays, invoiceFooter: s(o.invoiceFooter) }} /></Panel>
      <Panel title="Online payments" className="self-start" action={<Status meta={ready ? { label: "On", tone: "good" } : o.stripeAccountId ? { label: "Setup unfinished", tone: "warn" } : { label: "Off", tone: "neutral" }} />}>
        <p>{ready ? "Clients can pay invoices by card from their portal. Money goes straight to your Stripe account." : "Connect a Stripe account so clients can pay invoices by card from their portal. Money goes straight to you."}</p>
        {features.stripe() ? <ActionButton className="mt-4" variant={ready ? "outline" : "default"} action={connectStripe.bind(null, org, {})}>{ready ? "Update Stripe details" : o.stripeAccountId ? "Finish setup" : "Connect Stripe"}</ActionButton> : <p className="mt-3 rounded-md bg-muted px-3.5 py-2.5 text-sm text-muted-foreground">Stripe keys are not set on this deployment yet. You can still record payments by hand.</p>}
      </Panel>
    </div>
  );
}
