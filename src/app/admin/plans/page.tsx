import { PageHeader, Panel } from "@/components/app/bits";
import { PlanForm } from "@/components/forms/plan-form";
import { requireSuperAdmin } from "@/server/context";
import { features } from "@/server/env";
import { listPlans } from "@/server/services/admin";
export const metadata = { title: "Plans" };
export default async function AdminPlans() {
  await requireSuperAdmin();
  const plans = await listPlans();
  return <><PageHeader title="Plans" description={`Limits apply at once. New prices apply to new subscribers; current ones keep what they pay.${features.stripe() ? "" : " Add Stripe keys to sell paid plans."}`} /><div className="grid items-start gap-6 xl:grid-cols-3">{plans.map(({ _count, ...p }) => <Panel key={p.id} title={p.name} action={<span className="text-sm text-muted-foreground">{_count.subscriptions} {_count.subscriptions === 1 ? "organization" : "organizations"}</span>}><PlanForm plan={p} free={p.key === "free"} /></Panel>)}</div></>;
}
