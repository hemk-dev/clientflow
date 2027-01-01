import "server-only";
import { prisma } from "./db";
import { scopeArgs } from "./tenant-scope";

/**
 * A Prisma client locked to one organization. Every query on a tenant model is
 * rewritten to include `organizationId`, so a forgotten filter cannot leak
 * another tenant's rows. Models without a tenant column are refused outright.
 */
export function tenantDb(organizationId: string) {
  return prisma.$extends({
    name: "tenant",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          return query(scopeArgs(organizationId, model, operation, args) as typeof args);
        },
      },
    },
  });
}
export type TenantDb = ReturnType<typeof tenantDb>;
/** Either the scoped client or a transaction opened from it. */
export type TenantTx = Omit<TenantDb, "$transaction" | "$connect" | "$disconnect" | "$extends" | "$on" | "$use">;
