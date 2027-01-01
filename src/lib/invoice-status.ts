import type { InvoiceStatus } from "@/generated/prisma/enums";
import { isPastDue } from "./format";

/** The daily job stores OVERDUE, but screens must be right between runs too. */
export function currentStatus(i: { status: InvoiceStatus; dueDate: Date | string }): InvoiceStatus {
  return i.status === "SENT" && isPastDue(i.dueDate) ? "OVERDUE" : i.status;
}
export const isOpen = (s: InvoiceStatus) => s === "SENT" || s === "OVERDUE";
