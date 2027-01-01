import bcrypt from "bcryptjs";
import type { Prisma } from "../src/generated/prisma/client";
import { invoiceTotals, lineAmount } from "../src/lib/invoice-math";
import { DEFAULT_PLANS } from "../src/lib/plans";
import { db } from "./client";

/** A sample workspace for looking around. Every name is made up. Local use only. */
const PASSWORD = "clientflow-demo", SLUG = "fernway-studio";
const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
const day = (n: number) => new Date(today.getTime() + n * 86_400_000);
const at = (n: number, hour = 10) => new Date(Math.min(day(n).getTime() + hour * 3_600_000, Date.now() - 60_000));
const monthsAgo = (n: number, d: number) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - n, d));

async function main() {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) throw new Error("The demo workspace has public passwords. It does not run in production.");
  if (await db.organization.findUnique({ where: { slug: SLUG } })) return console.log("The demo workspace is already there.");
  await db.plan.createMany({ data: DEFAULT_PLANS, skipDuplicates: true });
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  const user = (name: string, email: string, title?: string) => db.user.upsert({ where: { email }, update: {}, create: { name, email, title, passwordHash, emailVerified: new Date(), lastActiveAt: new Date() } });
  const [owner, lead, designer, dev, clientUser] = await Promise.all([user("Mara Holt", "owner@demo.test", "Founder"), user("Jonas Lind", "manager@demo.test", "Project lead"), user("Ines Duarte", "designer@demo.test", "Designer"), user("Theo Novak", "developer@demo.test", "Developer"), user("Priya Nair", "client@demo.test")]);
  const plan = await db.plan.findUniqueOrThrow({ where: { key: "studio" } });
  const org = await db.organization.create({ data: { name: "Fernway Studio", slug: SLUG, billingEmail: "hello@demo.test", address: "12 Sample Street\nExampletown", defaultTaxBps: 1000, paymentTermsDays: 14, createdAt: day(-340), subscription: { create: { planId: plan.id, status: "TRIALING", trialEndsAt: day(12) } } } });
  const organizationId = org.id;
  const clients = await Promise.all(([
    ["Priya Nair", "Saffron & Rye Bakery", "ACTIVE", "Food", "priya@demo.test"], ["Daniel Osei", "Harbour Physio", "ACTIVE", "Health", "daniel@demo.test"],
    ["Lena Fischer", "Nordhaus Interiors", "ACTIVE", "Interiors", "lena@demo.test"], ["Owen Clarke", "Clarke Cycles", "LEAD", "Retail", "owen@demo.test"], ["Sofia Marin", "Marin Ceramics", "INACTIVE", "Craft", "sofia@demo.test"],
  ] as const).map(([name, companyName, status, industry, email], i) => db.client.create({ data: { organizationId, name, companyName, status, industry, email, ownerId: lead.id, createdAt: day(-320 + i * 60), source: i % 2 ? "Referral" : "Website" } })));
  const member = (userId: string, role: Prisma.OrganizationMemberUncheckedCreateInput["role"], hourlyCostCents: number, jobTitle?: string, clientId?: string) => db.organizationMember.create({ data: { organizationId, userId, role, hourlyCostCents, jobTitle, clientId, weeklyHours: 40 } });
  await Promise.all([member(owner.id, "OWNER", 7000, "Founder"), member(lead.id, "MANAGER", 5500, "Project lead"), member(designer.id, "MEMBER", 4500, "Designer"), member(dev.id, "MEMBER", 5000, "Developer"), member(clientUser.id, "CLIENT", 0, undefined, clients[0].id)]);
  await db.clientInteraction.createMany({ data: [
    { organizationId, clientId: clients[0].id, authorId: lead.id, type: "CALL", subject: "Kick-off call", body: "Wants online orders live before the spring market. Photos to be shot in the shop.", occurredAt: at(-30) },
    { organizationId, clientId: clients[0].id, authorId: lead.id, type: "NOTE", body: "Prefers a call over email for anything urgent.", occurredAt: at(-12) },
    { organizationId, clientId: clients[3].id, authorId: owner.id, type: "EMAIL", subject: "Asked for a quote", body: "Needs a small shop with pickup. Sent the outline, waiting for a reply.", occurredAt: at(-4) },
  ] });

  type T = [title: string, status: "TODO" | "IN_PROGRESS" | "REVIEW" | "COMPLETED", who: string | null, due: number | null, priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT", hours: number, spent: number, shared?: boolean];
  const project = async (o: { client: number; name: string; description: string; status: "PLANNING" | "ACTIVE" | "ON_HOLD" | "COMPLETED"; budget: number; start: number; end: number; people: string[]; milestones: [string, number, boolean][]; tasks: T[] }) => {
    const p = await db.project.create({ data: { organizationId, clientId: clients[o.client].id, name: o.name, description: o.description, status: o.status, budgetCents: o.budget * 100, startDate: day(o.start), deadline: day(o.end), completedAt: o.status === "COMPLETED" ? day(o.end) : null, createdAt: at(o.start), members: { create: o.people.map((userId, i) => ({ userId, isLead: i === 0 })) } } });
    const ms = []; for (const [i, [title, due, done]] of o.milestones.entries()) ms.push(await db.milestone.create({ data: { organizationId, projectId: p.id, title, dueDate: day(due), completedAt: done ? day(due) : null, position: i } }));
    const ts = []; for (const [i, [title, status, assigneeId, due, priority, hours, spent, shared]] of o.tasks.entries()) {
      const t = await db.task.create({ data: { organizationId, projectId: p.id, title, status, assigneeId, createdById: lead.id, dueDate: due === null ? null : day(due), priority, estimateMinutes: hours * 60, position: (i + 1) * 1000, visibility: shared ? "SHARED" : "INTERNAL", completedAt: status === "COMPLETED" ? at(Math.min(due ?? -3, -1)) : null, completedById: status === "COMPLETED" ? assigneeId : null, createdAt: at(o.start + 1) } });
      const rate = assigneeId === designer.id ? 4500 : assigneeId === dev.id ? 5000 : 5500;
      if (spent) await db.timeEntry.create({ data: { organizationId, taskId: t.id, userId: assigneeId, minutes: spent * 60, costCents: spent * rate, workedOn: day(Math.min(due ?? -3, -1)) } });
      ts.push(t);
    }
    await db.activityLog.create({ data: { organizationId, actorId: lead.id, projectId: p.id, clientId: p.clientId, action: "project.created", summary: `created the project ${o.name}`, entityType: "project", entityId: p.id, visibility: "SHARED", createdAt: at(o.start) } });
    return { p, ms, ts };
  };
  const bakery = await project({ client: 0, name: "Bakery website and online orders", description: "A new site with pickup orders, a seasonal menu the shop can edit, and photography of the morning bake.", status: "ACTIVE", budget: 8400, start: -32, end: 24, people: [lead.id, designer.id, dev.id], milestones: [["Brand and content", -18, true], ["Design", 3, false], ["Build and launch", 22, false]], tasks: [
    ["Collect brand files", "COMPLETED", lead.id, -24, "MEDIUM", 2, 2, true], ["Write the site map", "COMPLETED", lead.id, -20, "MEDIUM", 3, 4], ["Logo refresh", "COMPLETED", designer.id, -18, "HIGH", 8, 9], ["Homepage design", "REVIEW", designer.id, 1, "HIGH", 12, 13, true],
    ["Menu page on mobile", "IN_PROGRESS", designer.id, 2, "MEDIUM", 6, 3], ["Build the order form", "IN_PROGRESS", dev.id, 4, "URGENT", 14, 6], ["Connect card payments", "TODO", dev.id, 9, "HIGH", 8, 0], ["Send us your allergy list", "TODO", null, -2, "MEDIUM", 1, 0, true], ["Photograph the bakery", "TODO", lead.id, 6, "LOW", 5, 0] ] });
  const physio = await project({ client: 1, name: "Booking system refresh", description: "Simpler booking for patients, and fewer phone calls for the front desk.", status: "ACTIVE", budget: 5200, start: -50, end: 5, people: [lead.id, dev.id], milestones: [["Prototype", -25, true], ["Release", 4, false]], tasks: [["Map the booking steps", "COMPLETED", lead.id, -40, "MEDIUM", 4, 4], ["Clickable prototype", "COMPLETED", dev.id, -26, "HIGH", 16, 18], ["Calendar sync", "IN_PROGRESS", dev.id, -1, "URGENT", 12, 15], ["Front desk training", "TODO", lead.id, 5, "MEDIUM", 3, 0]] });
  const interiors = await project({ client: 2, name: "Portfolio redesign", description: "A quieter portfolio that gives each room its own page.", status: "COMPLETED", budget: 6800, start: -150, end: -62, people: [lead.id, designer.id, dev.id], milestones: [["Design", -110, true], ["Launch", -62, true]], tasks: [["Page templates", "COMPLETED", designer.id, -110, "HIGH", 20, 19], ["Build", "COMPLETED", dev.id, -75, "HIGH", 30, 33], ["Content entry", "COMPLETED", lead.id, -64, "LOW", 6, 5]] });
  await project({ client: 2, name: "Spring catalogue", description: "Print and web catalogue for the new collection.", status: "PLANNING", budget: 3900, start: 7, end: 60, people: [lead.id, designer.id], milestones: [["Concept", 20, false]], tasks: [["Gather product list", "TODO", lead.id, 10, "MEDIUM", 3, 0]] });
  await db.taskDependency.create({ data: { organizationId, taskId: bakery.ts[6].id, dependsOnId: bakery.ts[5].id } });
  await db.subtask.createMany({ data: ["Pickup times", "Order summary", "Error messages"].map((title, position) => ({ organizationId, taskId: bakery.ts[5].id, title, position, done: position === 0 })) });

  const [logo, home] = await Promise.all([
    db.deliverable.create({ data: { organizationId, projectId: bakery.p.id, milestoneId: bakery.ms[0].id, title: "Logo and colours", status: "APPROVED", submittedAt: at(-20), reviewedAt: at(-18), reviewedById: clientUser.id } }),
    db.deliverable.create({ data: { organizationId, projectId: bakery.p.id, milestoneId: bakery.ms[1].id, title: "Homepage design", description: "Desktop and mobile. Please check the opening hours and the order button text.", status: "IN_REVIEW", submittedAt: at(-1) } }),
    db.deliverable.create({ data: { organizationId, projectId: bakery.p.id, milestoneId: bakery.ms[2].id, title: "Order form", status: "PENDING" } }),
  ]);
  await db.comment.createMany({ data: [
    { organizationId, projectId: bakery.p.id, deliverableId: home.id, authorId: designer.id, body: "The header is darker than last time, so the photo of the loaves stands out.", visibility: "SHARED", createdAt: at(-1, 11) },
    { organizationId, projectId: bakery.p.id, taskId: bakery.ts[5].id, authorId: dev.id, body: "Pickup times work. The summary is next.", visibility: "INTERNAL", createdAt: at(-1, 15) },
    { organizationId, projectId: bakery.p.id, authorId: clientUser.id, body: "We are closed on the 14th, could that show on the site?", visibility: "SHARED", createdAt: at(-3, 9) },
    { organizationId, projectId: bakery.p.id, authorId: lead.id, body: "Yes. You will be able to add closed days yourself from the menu editor.", visibility: "SHARED", createdAt: at(-3, 12) },
  ] });
  await db.activityLog.createMany({ data: [
    { organizationId, actorId: clientUser.id, projectId: bakery.p.id, clientId: clients[0].id, action: "deliverable.approved", summary: "approved Logo and colours", entityType: "deliverable", entityId: logo.id, visibility: "SHARED", createdAt: at(-18) },
    { organizationId, actorId: designer.id, projectId: bakery.p.id, clientId: clients[0].id, action: "deliverable.submitted", summary: "submitted Homepage design for review", entityType: "deliverable", entityId: home.id, visibility: "SHARED", createdAt: at(-1) },
  ] });
  await db.notification.create({ data: { organizationId, userId: clientUser.id, type: "DELIVERABLE", title: "Homepage design is ready to review", body: bakery.p.name, href: `/portal/${SLUG}/projects/${bakery.p.id}?deliverable=${home.id}`, createdAt: at(-1) } });

  let n = 0;
  const invoice = async (client: number, projectId: string | null, issued: Date, lines: [string, number, number][], state: "PAID" | "SENT" | "DRAFT", partial = 0) => {
    const items = lines.map(([name, quantity, price], position) => ({ name, quantity, unitPriceCents: price * 100, amountCents: lineAmount({ quantity, unitPriceCents: price * 100 }), position }));
    const totals = invoiceTotals(items, { discountType: "PERCENT", discountValue: 0, taxBps: 1000 }), dueDate = new Date(issued.getTime() + 14 * 86_400_000), paidAt = new Date(Math.min(issued.getTime() + 9 * 86_400_000, Date.now()));
    const paid = state === "PAID" ? totals.totalCents : partial * 100;
    await db.invoice.create({ data: { organizationId, clientId: clients[client].id, projectId, number: `INV-${String(++n).padStart(4, "0")}`, status: state, currency: "USD", issueDate: issued, dueDate, taxBps: 1000, ...totals, paidCents: paid, sentAt: state === "DRAFT" ? null : issued, paidAt: state === "PAID" ? paidAt : null, createdAt: issued, notes: "Please put the invoice number in the transfer reference.", items: { create: items }, ...(paid ? { payments: { create: { amountCents: paid, currency: "USD", method: "BANK_TRANSFER", paidAt } } } : {}) } });
  };
  for (const [m, c, amount] of [[10, 4, 2100], [9, 4, 1800], [8, 2, 2600], [7, 1, 1450], [6, 4, 3200], [5, 2, 2200], [3, 1, 2400]] as const) await invoice(c, null, monthsAgo(m, 8), [["Monthly support", 1, amount]], "PAID");
  await invoice(2, interiors.p.id, day(-120), [["Design phase", 1, 3400]], "PAID"); await invoice(2, interiors.p.id, day(-60), [["Build and launch", 1, 3400]], "PAID");
  await invoice(0, bakery.p.id, day(-30), [["Website deposit", 1, 2800]], "PAID"); await invoice(1, physio.p.id, day(-28), [["Prototype", 1, 1900], ["Workshop", 2, 350]], "SENT", 1000);
  await invoice(0, bakery.p.id, day(-3), [["Design phase", 1, 3200], ["Photo licence", 4, 45]], "SENT"); await invoice(1, physio.p.id, day(0), [["Calendar sync", 12.5, 95]], "DRAFT");
  await db.organization.update({ where: { id: organizationId }, data: { nextInvoiceNumber: n + 1 } });
  console.log(`Demo workspace ready. Sign in with ${PASSWORD} as owner@demo.test, manager@demo.test, designer@demo.test, developer@demo.test or client@demo.test (client portal).`);
}
main().then(() => db.$disconnect(), async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
