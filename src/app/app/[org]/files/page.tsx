import { FileStack } from "lucide-react";
import { Empty, PageHeader, Pager } from "@/components/app/bits";
import { Files } from "@/components/app/files";
import { Filters } from "@/components/app/filters";
import { bytes } from "@/lib/format";
import { requireStaff } from "@/server/context";
import { getEntitlement, getUsage, limitsOf } from "@/server/services/billing";
import { listFiles } from "@/server/services/files";
import { clientOptions, projectOptions } from "@/server/services/options";

export const metadata = { title: "Files" };
export default async function FilesPage({ params, searchParams }: PageProps<"/app/[org]/files">) {
  const { org } = await params, sp = await searchParams, ctx = await requireStaff(org);
  const [list, projects, clients, usage, plan] = await Promise.all([listFiles(ctx, sp), projectOptions(ctx), ctx.can("clients:read") ? clientOptions(ctx) : [], getUsage(ctx), getEntitlement(ctx.org.id)]);
  const max = limitsOf(plan.plan).storage;
  return (
    <>
      <PageHeader title="Files" description={`${bytes(usage.storage)} used${max ? ` of ${bytes(max)}` : ""}. Upload from a project, task or deliverable.`} />
      <Filters search="Search files" filters={[...(clients.length ? [{ name: "client", label: "Any client", options: clients }] : []), { name: "project", label: "Any project", options: projects.map(({ value, label }) => ({ value, label })) }, { name: "sort", label: "Newest first", options: [{ value: "name", label: "By name" }, { value: "sizeBytes", label: "Largest first" }] }]} />
      <div className="panel">{list.rows.length ? <Files org={org} me={ctx.user.id} manage={ctx.can("files:manage")} files={list.rows.map((f) => ({ ...f, fixed: !!(f.taskId || f.deliverableId), note: `${f.project.client.companyName ?? f.project.client.name} / ${f.project.name}` }))} /> : <Empty icon={FileStack} title="No files here">Files from every project you can open are listed in one place.</Empty>}</div>
      <Pager base={`/app/${org}/files`} sp={sp} {...list} />
    </>
  );
}
