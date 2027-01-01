import { FileStack } from "lucide-react";
import { Empty, PageHeader, Pager } from "@/components/app/bits";
import { Files } from "@/components/app/files";
import { Filters } from "@/components/app/filters";
import { requirePortal } from "@/server/context";
import { listFiles } from "@/server/services/files";
import { projectOptions } from "@/server/services/options";
export const metadata = { title: "Files" };
export default async function PortalFiles({ params, searchParams }: PageProps<"/portal/[org]/files">) {
  const { org } = await params, sp = await searchParams, ctx = await requirePortal(org), [list, projects] = await Promise.all([listFiles(ctx, sp), projectOptions(ctx)]);
  return <><PageHeader title="Files" description="Everything shared between you and the team. Upload from inside a project." /><Filters search="Search files" filters={[{ name: "project", label: "Any project", options: projects.map(({ value, label }) => ({ value, label })) }]} /><div className="panel">{list.rows.length ? <Files org={org} me={ctx.user.id} manage={false} files={list.rows.map((f) => ({ ...f, note: f.project.name }))} /> : <Empty icon={FileStack} title="No files here">Shared files are collected on this page.</Empty>}</div><Pager base={`/portal/${org}/files`} sp={sp} {...list} /></>;
}
