export const NOTIFICATION_TYPES = {
  TASK_ASSIGNED: { label: "A task is assigned to me", email: true },
  MENTION: { label: "Someone mentions me", email: true },
  COMMENT: { label: "New comments on my work", email: false },
  DEADLINE: { label: "Deadlines are close or missed", email: true },
  DELIVERABLE: { label: "Deliverables are submitted or reviewed", email: true },
  INVOICE: { label: "Invoices are sent, paid or overdue", email: true },
  PROJECT: { label: "I am added to a project, or its status changes", email: false },
  TEAM: { label: "Someone joins the workspace", email: false },
} as const;
export type NotificationType = keyof typeof NOTIFICATION_TYPES;
export type NotificationPrefs = Partial<Record<NotificationType, { inApp: boolean; email: boolean }>>;

export function prefFor(prefs: unknown, type: NotificationType) {
  const p = (prefs as NotificationPrefs | null)?.[type];
  return { inApp: p?.inApp ?? true, email: p?.email ?? NOTIFICATION_TYPES[type].email };
}
