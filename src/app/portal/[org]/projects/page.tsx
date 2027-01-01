import { FolderKanban } from "lucide-react";
import { Empty, PageHeader } from "@/components/app/bits";
import { PortalProjects } from "@/components/app/portal-projects";
import { requirePortal } from "@/server/context";
import { portalHome } from "@/server/services/analytics";
export const metadata = { title: "Projects" };
export default async function PortalProjectsPage({ params }: PageProps<"/portal/[org]/projects">) {
  const { org } = await params, { projects } = await portalHome(await requirePortal(org));
  return <><PageHeader title="Projects" />{projects.length ? <PortalProjects org={org} projects={projects} /> : <div className="panel"><Empty icon={FolderKanban} title="No projects yet">They will show up here as soon as work is planned.</Empty></div>}</>;
}
