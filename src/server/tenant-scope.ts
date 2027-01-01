/** Models that carry `organizationId`. Anything else is unreachable through `tenantDb`. */
export const TENANT_MODELS = new Set([
  "OrganizationMember", "Invitation", "Client", "ClientInteraction", "Project", "ProjectMember", "Milestone", "Deliverable", "Task", "Subtask",
  "TaskDependency", "TimeEntry", "Comment", "Attachment", "Invoice", "Payment", "Subscription", "SubscriptionInvoice", "Notification", "ActivityLog",
]);

type Rec = Record<string, unknown>;
export class TenantViolation extends Error {}

export function scopeArgs(organizationId: string, model: string, operation: string, input: unknown): Rec {
  if (!TENANT_MODELS.has(model)) throw new TenantViolation(`${model} is not tenant data; it cannot be used through tenantDb`);
  if (!organizationId) throw new TenantViolation("tenantDb needs an organization");
  const args = { ...(input as Rec | undefined) };

  const own = (row: unknown): Rec => {
    const r = row as Rec;
    if (r.organizationId !== undefined && r.organizationId !== organizationId) throw new TenantViolation(`Refused to write ${model} for another organization`);
    return { ...r, organizationId };
  };
  const keep = (row: unknown): Rec => {
    const r = row as Rec;
    if (r.organizationId !== undefined || r.organization !== undefined) throw new TenantViolation(`Refused to move ${model} to another organization`);
    return r;
  };
  const many = (data: unknown) => (Array.isArray(data) ? data.map(own) : own(data));

  switch (operation) {
    case "findFirst": case "findFirstOrThrow": case "findMany": case "count": case "aggregate": case "groupBy": case "deleteMany":
      args.where = { AND: [args.where ?? {}, { organizationId }] };
      return args;
    case "updateMany": case "updateManyAndReturn":
      args.where = { AND: [args.where ?? {}, { organizationId }] };
      args.data = keep(args.data);
      return args;
    case "findUnique": case "findUniqueOrThrow": case "delete":
      args.where = { ...(args.where as Rec), AND: [{ organizationId }] };
      return args;
    case "update":
      args.where = { ...(args.where as Rec), AND: [{ organizationId }] };
      args.data = keep(args.data);
      return args;
    case "create":
      args.data = own(args.data);
      return args;
    case "createMany": case "createManyAndReturn":
      args.data = many(args.data);
      return args;
    case "upsert":
      args.where = { ...(args.where as Rec), AND: [{ organizationId }] };
      args.create = own(args.create);
      args.update = keep(args.update);
      return args;
    default:
      throw new TenantViolation(`Unsupported operation ${operation} on ${model}`);
  }
}
