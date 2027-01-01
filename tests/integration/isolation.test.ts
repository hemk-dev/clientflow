import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { addComment, listComments } from "@/server/services/comments";
import { deleteClient, getClient, listClients, updateClient } from "@/server/services/clients";
import { findFile, listFiles, startUpload } from "@/server/services/files";
import { getInvoice, listInvoices } from "@/server/services/invoices";
import { getProject, listProjects, reviewDeliverable } from "@/server/services/projects";
import { addDependency, createTask, getTask } from "@/server/services/tasks";
import { agency, code, reset, type Agency } from "./world";

let a: Agency, b: Agency;
beforeAll(async () => { await reset(); a = await agency("alpha"); b = await agency("beta"); });
const draftTask = { title: "T", description: null, status: "TODO" as const, priority: "MEDIUM" as const, assigneeId: null, milestoneId: null, dueDate: null, estimateHours: 0, shared: false };

describe("between organizations", () => {
  it("cannot read, change or delete another organization's rows by id", async () => {
    await expect(getClient(a.owner, b.client.id)).rejects.toMatchObject(code("NOT_FOUND"));
    await expect(getProject(a.owner, b.project.id)).rejects.toMatchObject(code("NOT_FOUND"));
    await expect(updateClient(a.owner, { id: b.client.id, values: { name: "Hacked", companyName: null, email: null, phone: null, website: null, address: null, industry: null, source: null, notes: null, status: "LEAD", ownerId: null } })).rejects.toMatchObject(code("NOT_FOUND"));
    await expect(deleteClient(a.owner, { id: b.other.id })).rejects.toMatchObject(code("NOT_FOUND"));
    expect((await prisma.client.findUniqueOrThrow({ where: { id: b.client.id } })).name).toBe("Ada");
  });
  it("lists only its own rows", async () => {
    expect((await listClients(a.owner, {})).rows.every((c) => c.organizationId === a.org.id)).toBe(true);
    expect((await listProjects(a.owner, {})).rows.map((p) => p.id)).toEqual([a.project.id]);
  });
  it("cannot attach work to another organization's project or people", async () => {
    await expect(createTask(a.owner, { ...draftTask, projectId: b.project.id })).rejects.toMatchObject(code("NOT_FOUND"));
    await expect(createTask(a.owner, { ...draftTask, projectId: a.project.id, assigneeId: b.owner.user.id })).rejects.toMatchObject(code("INVALID"));
    await expect(startUpload(a.owner, { projectId: b.project.id, taskId: null, deliverableId: null, name: "a.pdf", size: 10, shared: false })).rejects.toMatchObject(code("NOT_FOUND"));
  });
  it("is stopped by the database even if the code above it is wrong", async () => {
    await expect(prisma.project.create({ data: { organizationId: a.org.id, clientId: b.client.id, name: "Mixed" } })).rejects.toThrow();
    await expect(prisma.task.create({ data: { organizationId: a.org.id, projectId: b.project.id, title: "Mixed" } })).rejects.toThrow();
  });
});

describe("inside one organization", () => {
  it("shows a member only the projects they are assigned to", async () => {
    expect((await listProjects(a.member, {})).rows).toHaveLength(0);
    await expect(getProject(a.member, a.project.id)).rejects.toMatchObject(code("NOT_FOUND"));
    await prisma.projectMember.create({ data: { organizationId: a.org.id, projectId: a.project.id, userId: a.member.user.id } });
    expect((await getProject(a.member, a.project.id)).id).toBe(a.project.id);
    expect((await listInvoices(a.member, {})).rows).toHaveLength(0);
  });
  it("shows a portal user their own client's work and nothing internal", async () => {
    const hidden = await prisma.project.create({ data: { organizationId: a.org.id, clientId: a.other.id, name: "Someone else's" } });
    const inner = await createTask(a.owner, { ...draftTask, projectId: a.project.id, title: "Internal" }), shared = await createTask(a.owner, { ...draftTask, projectId: a.project.id, title: "Shared", shared: true });
    await expect(getProject(a.portal, hidden.id)).rejects.toMatchObject(code("NOT_FOUND"));
    await expect(getTask(a.portal, inner.id)).rejects.toMatchObject(code("NOT_FOUND"));
    expect((await getTask(a.portal, shared.id)).title).toBe("Shared");
    await addComment(a.owner, { projectId: a.project.id, taskId: null, deliverableId: null, body: "Team only", shared: false });
    await addComment(a.owner, { projectId: a.project.id, taskId: null, deliverableId: null, body: "For everyone", shared: true });
    expect((await listComments(a.portal, { projectId: a.project.id })).map((c) => c.body)).toEqual(["For everyone"]);
    expect(await listComments(a.owner, { projectId: a.project.id })).toHaveLength(2);
    const base = { organizationId: a.org.id, projectId: a.project.id, contentType: "application/pdf", sizeBytes: 1, status: "READY" as const };
    const secret = await prisma.attachment.create({ data: { ...base, name: "margin.pdf", storageKey: "k1" } }); await prisma.attachment.create({ data: { ...base, name: "brief.pdf", storageKey: "k2", visibility: "SHARED" } });
    await expect(findFile(a.portal, secret.id)).rejects.toMatchObject(code("NOT_FOUND"));
    expect((await listFiles(a.portal, {})).rows.map((f) => f.name)).toEqual(["brief.pdf"]);
  });
  it("hides drafts and other clients' invoices from the portal", async () => {
    const day = new Date("2027-01-01"), base = { organizationId: a.org.id, currency: "USD", issueDate: day, dueDate: day, totalCents: 100 };
    const draft = await prisma.invoice.create({ data: { ...base, clientId: a.client.id, number: "D-1" } }), sent = await prisma.invoice.create({ data: { ...base, clientId: a.client.id, number: "S-1", status: "SENT" } }), theirs = await prisma.invoice.create({ data: { ...base, clientId: a.other.id, number: "S-2", status: "SENT" } });
    expect((await listInvoices(a.portal, {})).rows.map((i) => i.id)).toEqual([sent.id]);
    for (const id of [draft.id, theirs.id]) await expect(getInvoice(a.portal, id)).rejects.toMatchObject(code("NOT_FOUND"));
  });
  it("lets only the client approve, and keeps who and when", async () => {
    const d = await prisma.deliverable.create({ data: { organizationId: a.org.id, projectId: a.project.id, title: "Design", status: "IN_REVIEW" } });
    await expect(reviewDeliverable(b.portal, { id: d.id, decision: "APPROVED", note: null })).rejects.toMatchObject(code("NOT_FOUND"));
    await reviewDeliverable(a.portal, { id: d.id, decision: "REVISION_REQUESTED", note: "Darker" });
    expect(await prisma.deliverable.findUniqueOrThrow({ where: { id: d.id } })).toMatchObject({ status: "REVISION_REQUESTED", reviewNote: "Darker", reviewedById: a.portal.user.id });
    await expect(reviewDeliverable(a.portal, { id: d.id, decision: "APPROVED", note: null })).rejects.toMatchObject(code("CONFLICT"));
  });
  it("blocks a task until the one before it is done, and refuses circles", async () => {
    const [one, two, three] = await Promise.all(["1", "2", "3"].map((title) => createTask(a.owner, { ...draftTask, projectId: a.project.id, title })));
    await addDependency(a.owner, { taskId: two.id, dependsOnId: one.id }); await addDependency(a.owner, { taskId: three.id, dependsOnId: two.id });
    await expect(addDependency(a.owner, { taskId: one.id, dependsOnId: three.id })).rejects.toMatchObject(code("CONFLICT"));
    const { moveTask } = await import("@/server/services/tasks");
    await expect(moveTask(a.owner, { id: two.id, status: "COMPLETED", beforeId: null, afterId: null })).rejects.toMatchObject(code("CONFLICT"));
    await moveTask(a.owner, { id: one.id, status: "COMPLETED", beforeId: null, afterId: null }); await moveTask(a.owner, { id: two.id, status: "COMPLETED", beforeId: null, afterId: null });
    expect((await prisma.task.findUniqueOrThrow({ where: { id: two.id } })).completedById).toBe(a.owner.user.id);
  });
});
