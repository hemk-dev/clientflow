import type { Role } from "@/generated/prisma/enums";

export const PERMISSIONS = {
  "clients:read": "View clients",
  "clients:manage": "Add and edit clients",
  "projects:read_all": "View every project",
  "projects:manage": "Create and edit projects",
  "tasks:manage": "Create and edit tasks",
  "files:manage": "Upload and delete files",
  "invoices:read": "View invoices and payments",
  "invoices:manage": "Create, send and collect invoices",
  "reports:read": "View financial reports",
  "team:read": "View the team",
  "team:manage": "Invite people and change roles",
  "org:manage": "Change workspace settings",
  "audit:read": "View the audit log",
  "billing:manage": "Manage the ClientFlow subscription",
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  OWNER: ALL_PERMISSIONS,
  ADMIN: ALL_PERMISSIONS.filter((p) => p !== "billing:manage"),
  MANAGER: ["clients:read", "clients:manage", "projects:read_all", "projects:manage", "tasks:manage", "files:manage", "invoices:read", "team:read"],
  MEMBER: ["tasks:manage", "files:manage", "team:read"],
  CLIENT: [],
};

/** Role defaults, plus per-person grants, minus per-person revokes. Owners are never restricted; portal users never gain. */
export function resolvePermissions(role: Role, grants: string[] = [], revokes: string[] = []): Permission[] {
  if (role === "OWNER") return [...ALL_PERMISSIONS];
  if (role === "CLIENT") return [];
  const set = new Set<string>([...ROLE_PERMISSIONS[role], ...grants]);
  revokes.forEach((p) => set.delete(p));
  return ALL_PERMISSIONS.filter((p) => set.has(p));
}

export const ROLE_LABELS: Record<Role, string> = { OWNER: "Owner", ADMIN: "Admin", MANAGER: "Manager", MEMBER: "Member", CLIENT: "Client" };
export const ROLE_HELP: Record<Role, string> = {
  OWNER: "Everything, including billing and closing the workspace.",
  ADMIN: "Everything except the ClientFlow subscription.",
  MANAGER: "Runs clients, projects and tasks. Can view invoices.",
  MEMBER: "Works on tasks and files in the projects they are assigned to.",
  CLIENT: "Uses the client portal only.",
};

/** Who may hand out, change or remove which role. */
export function canAssignRole(actor: Role, target: Role) {
  if (actor === "OWNER") return true;
  if (actor === "ADMIN") return target !== "OWNER";
  return target === "MEMBER" || target === "CLIENT";
}
