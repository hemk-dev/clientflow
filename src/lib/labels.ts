import type { ClientStatus, DeliverableStatus, InvoiceStatus, OrgStatus, ProjectStatus, SubscriptionStatus, TaskPriority, TaskStatus } from "@/generated/prisma/enums";

export type Tone = "neutral" | "info" | "good" | "warn" | "bad" | "accent";
type Meta = { label: string; tone: Tone };

export const CLIENT_STATUS: Record<ClientStatus, Meta> = {
  LEAD: { label: "Lead", tone: "info" }, CONTACTED: { label: "Contacted", tone: "info" }, PROPOSAL: { label: "Proposal", tone: "accent" },
  ACTIVE: { label: "Active", tone: "good" }, INACTIVE: { label: "Inactive", tone: "neutral" }, LOST: { label: "Lost", tone: "bad" },
};
export const PROJECT_STATUS: Record<ProjectStatus, Meta> = {
  PLANNING: { label: "Planning", tone: "info" }, ACTIVE: { label: "Active", tone: "good" }, ON_HOLD: { label: "On hold", tone: "warn" }, COMPLETED: { label: "Completed", tone: "neutral" },
};
export const TASK_STATUS: Record<TaskStatus, Meta> = {
  TODO: { label: "To do", tone: "neutral" }, IN_PROGRESS: { label: "In progress", tone: "info" }, REVIEW: { label: "Review", tone: "accent" }, COMPLETED: { label: "Completed", tone: "good" },
};
export const TASK_STATUSES: TaskStatus[] = ["TODO", "IN_PROGRESS", "REVIEW", "COMPLETED"];
export const TASK_PRIORITY: Record<TaskPriority, Meta> = {
  LOW: { label: "Low", tone: "neutral" }, MEDIUM: { label: "Medium", tone: "info" }, HIGH: { label: "High", tone: "warn" }, URGENT: { label: "Urgent", tone: "bad" },
};
export const DELIVERABLE_STATUS: Record<DeliverableStatus, Meta> = {
  PENDING: { label: "Not submitted", tone: "neutral" }, IN_REVIEW: { label: "Awaiting approval", tone: "accent" }, APPROVED: { label: "Approved", tone: "good" }, REVISION_REQUESTED: { label: "Changes requested", tone: "warn" },
};
export const INVOICE_STATUS: Record<InvoiceStatus, Meta> = {
  DRAFT: { label: "Draft", tone: "neutral" }, SENT: { label: "Sent", tone: "info" }, PAID: { label: "Paid", tone: "good" }, OVERDUE: { label: "Overdue", tone: "bad" }, VOID: { label: "Void", tone: "neutral" },
};
export const ORG_STATUS: Record<OrgStatus, Meta> = {
  ACTIVE: { label: "Active", tone: "good" }, SUSPENDED: { label: "Suspended", tone: "warn" }, DEACTIVATED: { label: "Deactivated", tone: "bad" },
};
export const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, Meta> = {
  TRIALING: { label: "Trial", tone: "info" }, ACTIVE: { label: "Active", tone: "good" }, PAST_DUE: { label: "Past due", tone: "bad" }, CANCELED: { label: "Canceled", tone: "neutral" }, INCOMPLETE: { label: "Incomplete", tone: "warn" },
};
export const PAYMENT_METHODS = { BANK_TRANSFER: "Bank transfer", CARD: "Card", CASH: "Cash", CHECK: "Check", OTHER: "Other" } as const;
export const INTERACTION_TYPES = { NOTE: "Note", CALL: "Call", EMAIL: "Email", MEETING: "Meeting" } as const;
export const CURRENCIES = ["USD", "EUR", "GBP", "INR", "AUD", "CAD", "SGD", "AED", "NZD", "CHF"] as const;
