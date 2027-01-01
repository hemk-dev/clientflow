import { z } from "zod";
import { CURRENCIES } from "@/lib/labels";

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters`);
const required = (label: string, max = 160) => text(max).min(1, `${label} is required`);
const optional = (max = 200) => text(max).optional().transform((v) => v || null);
export const id = z.string().min(1).max(64);
const optionalId = z.string().max(64).nullish().transform((v) => (v && v !== "none" ? v : null));

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date").refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), "Enter a real date");
const day = isoDate.transform((s) => new Date(`${s}T00:00:00Z`));
const optionalDay = z.union([z.literal(""), isoDate]).nullish().transform((s) => (s ? new Date(`${s}T00:00:00Z`) : null));

/** A decimal typed by a person ("1,250.50") turned into an integer of 1/100ths. */
const hundredths = (label: string, max: number) => z.union([z.string(), z.number()])
  .transform((v, ctx) => {
    const raw = String(v).replace(/,/g, "").trim() || "0";
    const n = /^\d+(\.\d{1,2})?$/.test(raw) ? Number(raw) : NaN;
    if (Number.isNaN(n) || n > max) {
      ctx.addIssue({ code: "custom", message: Number.isNaN(n) ? `${label}: use a positive number with up to 2 decimals` : `${label} is too large` });
      return z.NEVER;
    }
    return Math.round(n * 100);
  });
const MAX_MONEY = 10_000_000;

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address"));
const optionalEmail = z.union([z.literal(""), email]).optional().transform((v) => v || null);
const optionalUrl = z.string().trim().max(300).optional()
  .transform((v) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : null))
  .refine((v) => v === null || URL.canParse(v), "Enter a valid web address");
/** bcrypt ignores input after 72 bytes, so longer passwords are refused. */
export const password = z.string().min(10, "Use at least 10 characters").refine((p) => new TextEncoder().encode(p).length <= 72, "Use 72 characters or fewer");

// Auth
export const registerSchema = z.object({ name: required("Your name", 80), email, password, inviteToken: z.string().max(200).optional() });
export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(200), next: z.string().max(500).optional() });
export const emailOnlySchema = z.object({ email });
export const resetSchema = z.object({ token: z.string().min(10).max(200), password });
export const profileSchema = z.object({ name: required("Your name", 80), title: optional(80), phone: optional(40), timezone: z.string().max(60).refine((tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }, "Unknown time zone") });
export const changePasswordSchema = z.object({ current: z.string().max(200), password });
export const prefsSchema = z.record(z.string().max(40), z.object({ inApp: z.boolean(), email: z.boolean() }));

// Organization
export const createOrgSchema = z.object({ name: required("Workspace name", 80), currency: z.enum(CURRENCIES) });
export const orgSettingsSchema = z.object({
  name: required("Workspace name", 80), currency: z.enum(CURRENCIES), billingEmail: optionalEmail, address: optional(400), taxId: optional(60), website: optionalUrl,
  invoicePrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{1,10}$/, "Use up to 10 letters, numbers or dashes"),
  defaultTax: hundredths("Tax", 100), paymentTermsDays: z.coerce.number().int().min(0).max(365), invoiceFooter: optional(500),
});
export const inviteSchema = z.object({ email, role: z.enum(["OWNER", "ADMIN", "MANAGER", "MEMBER"]) });
export const inviteClientSchema = z.object({ clientId: id, email });
export const memberSchema = z.object({
  memberId: id, role: z.enum(["OWNER", "ADMIN", "MANAGER", "MEMBER"]), jobTitle: optional(80), hourlyCost: hundredths("Hourly cost", 100_000),
  weeklyHours: z.coerce.number().int().min(0).max(100), grants: z.array(z.string().max(40)).max(40), revokes: z.array(z.string().max(40)).max(40),
});

// CRM
export const clientSchema = z.object({
  name: required("Contact name", 120), companyName: optional(160), email: optionalEmail, phone: optional(40), website: optionalUrl, address: optional(400),
  industry: optional(80), source: optional(80), notes: optional(5000), status: z.enum(["LEAD", "CONTACTED", "PROPOSAL", "ACTIVE", "INACTIVE", "LOST"]), ownerId: optionalId,
});
export const interactionSchema = z.object({ clientId: id, type: z.enum(["NOTE", "CALL", "EMAIL", "MEETING"]), subject: optional(160), body: required("Details", 5000), occurredAt: day });

// Projects
export const projectSchema = z.object({
  name: required("Project name", 160), clientId: z.string().min(1, "Choose a client").max(64), description: optional(5000),
  status: z.enum(["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED"]), budget: hundredths("Budget", MAX_MONEY), startDate: optionalDay, deadline: optionalDay,
}).refine((p) => !p.startDate || !p.deadline || p.deadline >= p.startDate, { path: ["deadline"], message: "The deadline is before the start date" });
export const milestoneSchema = z.object({ projectId: id, title: required("Milestone", 160), description: optional(2000), dueDate: optionalDay });
export const deliverableSchema = z.object({ projectId: id, milestoneId: optionalId, title: required("Deliverable", 160), description: optional(2000) });
export const reviewSchema = z.object({ id, decision: z.enum(["APPROVED", "REVISION_REQUESTED"]), note: optional(3000) })
  .refine((r) => r.decision === "APPROVED" || !!r.note, { path: ["note"], message: "Say what needs to change" });

// Tasks
export const taskSchema = z.object({
  projectId: z.string().min(1, "Choose a project").max(64), title: required("Task", 200), description: optional(8000), status: z.enum(["TODO", "IN_PROGRESS", "REVIEW", "COMPLETED"]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]), assigneeId: optionalId, milestoneId: optionalId, dueDate: optionalDay,
  estimateHours: hundredths("Estimate", 10_000), shared: z.boolean(),
});
export const moveTaskSchema = z.object({ id, status: z.enum(["TODO", "IN_PROGRESS", "REVIEW", "COMPLETED"]), beforeId: id.nullable(), afterId: id.nullable() });
export const timeSchema = z.object({ taskId: id, hours: hundredths("Hours", 24), workedOn: day, note: optional(300) }).refine((t) => t.hours > 0, { path: ["hours"], message: "Enter the hours worked" });

// Collaboration
export const commentSchema = z.object({ projectId: id, taskId: optionalId, deliverableId: optionalId, body: required("Comment", 5000), shared: z.boolean() });
export const uploadSchema = z.object({ projectId: id, taskId: optionalId, deliverableId: optionalId, name: required("File name", 200), size: z.number().int().positive(), shared: z.boolean() });

// Invoices
export const invoiceSchema = z.object({
  clientId: z.string().min(1, "Choose a client").max(64), projectId: optionalId, issueDate: day, dueDate: day, notes: optional(2000),
  discountType: z.enum(["PERCENT", "FIXED"]), discountValue: hundredths("Discount", MAX_MONEY), tax: hundredths("Tax", 100),
  items: z.array(z.object({ name: required("Service", 160), description: optional(500), quantity: hundredths("Quantity", 100_000), unitPrice: hundredths("Price", MAX_MONEY) })).min(1, "Add at least one line").max(100),
}).refine((i) => i.dueDate >= i.issueDate, { path: ["dueDate"], message: "The due date is before the issue date" })
  .refine((i) => i.discountType === "FIXED" || i.discountValue <= 10_000, { path: ["discountValue"], message: "A percentage discount cannot exceed 100" })
  // Totals are stored as 32-bit integers of cents.
  .refine((i) => i.items.reduce((s, l) => s + (l.quantity * l.unitPrice) / 100, 0) * (1 + i.tax / 10_000) <= 2_000_000_000, { path: ["items"], message: "The invoice total is too large" });
export const paymentSchema = z.object({ invoiceId: id, amount: hundredths("Amount", MAX_MONEY), method: z.enum(["BANK_TRANSFER", "CARD", "CASH", "CHECK", "OTHER"]), reference: optional(120), paidAt: day })
  .refine((p) => p.amount > 0, { path: ["amount"], message: "Enter the amount received" });

// Platform
const limit = z.union([z.literal(""), z.coerce.number().int().min(0).max(10_000_000)]).transform((v) => (v === "" ? null : v));
export const planSchema = z.object({
  id, name: required("Name", 60), description: text(200), features: text(2000), monthly: hundredths("Monthly price", 100_000), yearly: hundredths("Yearly price", 1_000_000),
  maxMembers: limit, maxClients: limit, maxProjects: limit, maxStorageMb: limit, trialDays: z.coerce.number().int().min(0).max(90), isPublic: z.boolean(),
});
export const orgStatusSchema = z.object({ organizationId: id, status: z.enum(["ACTIVE", "SUSPENDED", "DEACTIVATED"]), reason: optional(300) });

/** Turns page `searchParams` into safe list options. */
export function listParams<S extends string>(sp: Record<string, string | string[] | undefined>, sorts: readonly S[], fallback: S, fallbackDir: "asc" | "desc" = "desc") {
  const one = (k: string) => { const v = sp[k]; return (Array.isArray(v) ? v[0] : v)?.slice(0, 100) || undefined; };
  const sort = sorts.find((s) => s === one("sort")) ?? fallback;
  const dir = one("dir") === "asc" ? "asc" as const : one("dir") === "desc" ? "desc" as const : fallbackDir;
  const page = Math.min(Math.max(Number.parseInt(one("page") ?? "1", 10) || 1, 1), 10_000);
  return { q: one("q")?.trim(), sort, dir, page, get: one };
}
/** Accepts a filter value only when it is one of the allowed ones. */
export function oneOf<T extends string>(value: string | undefined, allowed: Record<T, unknown>): T | undefined {
  return value && Object.hasOwn(allowed, value) ? (value as T) : undefined;
}
