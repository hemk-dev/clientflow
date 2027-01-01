import { resolvePermissions, type Permission } from "@/lib/permissions";
import type { Role } from "@/generated/prisma/enums";
/** Read from the real permission rules, so the page cannot drift from the product. */
const roles: [string, Role][] = [["Admin", "ADMIN"], ["Manager", "MANAGER"], ["Member", "MEMBER"], ["Client", "CLIENT"]];
const rows: [string, Permission][] = [["Manage projects", "projects:manage"], ["Manage clients", "clients:manage"], ["Create invoices", "invoices:manage"], ["Invite the team", "team:manage"], ["Read financial reports", "reports:read"]];
export const can = { roles: roles.map(([r]) => r), rows: [["Follow their projects", true, true, true, true] as [string, ...boolean[]], ...rows.map(([l, p]) => [l, ...roles.map(([, r]) => resolvePermissions(r, [], []).includes(p))] as [string, ...boolean[]])] };
