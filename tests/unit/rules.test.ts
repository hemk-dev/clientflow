import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";
import { contentMatchesType, typeForName } from "@/lib/files";
import { invoiceTotals, lineAmount } from "@/lib/invoice-math";
import { currentStatus } from "@/lib/invoice-status";
import { mentionIds, plainMentions } from "@/lib/mentions";
import { ALL_PERMISSIONS, canAssignRole, resolvePermissions } from "@/lib/permissions";
import { safeNext } from "@/lib/utils";
import { invoiceSchema, passwordLike, projectSchema, taskSchema } from "./schemas";
import { scopeArgs, TenantViolation } from "@/server/tenant-scope";

describe("invoice math", () => {
  it("adds lines, takes the discount off first, then adds tax", () => {
    expect(invoiceTotals([{ quantity: 2, unitPriceCents: 10_000 }, { quantity: 1.5, unitPriceCents: 3_333 }], { discountType: "PERCENT", discountValue: 1000, taxBps: 2000 })).toEqual({ subtotalCents: 25_000, discountCents: 2_500, taxCents: 4_500, totalCents: 27_000 });
  });
  it("never lets a fixed discount push the total below zero", () => {
    expect(invoiceTotals([{ quantity: 1, unitPriceCents: 500 }], { discountType: "FIXED", discountValue: 9_999, taxBps: 1000 }).totalCents).toBe(0);
  });
  it("has no floating point drift", () => { expect(lineAmount({ quantity: 1.1, unitPriceCents: 1_010 })).toBe(1_111); expect(lineAmount({ quantity: 0.07, unitPriceCents: 10_000 })).toBe(700); });
  it("calls a sent invoice overdue only after its due date", () => {
    const today = new Date(new Date().toISOString().slice(0, 10)), before = new Date(today.getTime() - 86_400_000);
    expect(currentStatus({ status: "SENT", dueDate: today })).toBe("SENT"); expect(currentStatus({ status: "SENT", dueDate: before })).toBe("OVERDUE"); expect(currentStatus({ status: "PAID", dueDate: before })).toBe("PAID");
  });
});

describe("permissions", () => {
  it("gives portal users no staff permission, even when one is granted by mistake", () => expect(resolvePermissions("CLIENT", ["invoices:manage"], [])).toEqual([]));
  it("applies grants and revokes on top of the role", () => {
    expect(resolvePermissions("MEMBER", ["reports:read"], [])).toContain("reports:read");
    expect(resolvePermissions("MANAGER", [], ["clients:manage"])).not.toContain("clients:manage");
  });
  it("keeps billing with the owner", () => { expect(resolvePermissions("OWNER")).toEqual(ALL_PERMISSIONS); expect(resolvePermissions("ADMIN")).not.toContain("billing:manage"); });
  it("stops people from handing out roles above their own", () => { expect(canAssignRole("ADMIN", "OWNER")).toBe(false); expect(canAssignRole("MANAGER", "ADMIN")).toBe(false); expect(canAssignRole("OWNER", "OWNER")).toBe(true); });
});

describe("tenant scope", () => {
  it("adds the organization to every read, and cannot be widened with OR", () => {
    expect(scopeArgs("a", "Client", "findMany", { where: { OR: [{ id: "1" }, { organizationId: "b" }] } }).where).toEqual({ AND: [{ OR: [{ id: "1" }, { organizationId: "b" }] }, { organizationId: "a" }] });
    expect(scopeArgs("a", "Client", "findMany", undefined).where).toEqual({ AND: [{}, { organizationId: "a" }] });
  });
  it("refuses to write or move a row into another organization", () => {
    expect(() => scopeArgs("a", "Client", "create", { data: { organizationId: "b" } })).toThrow(TenantViolation);
    expect(() => scopeArgs("a", "Client", "update", { where: { id: "1" }, data: { organizationId: "b" } })).toThrow(TenantViolation);
  });
  it("refuses tables that hold no tenant data, unknown operations and an empty id", () => {
    expect(() => scopeArgs("a", "User", "findMany", {})).toThrow(TenantViolation); expect(() => scopeArgs("a", "Client", "somethingNew", {})).toThrow(TenantViolation); expect(() => scopeArgs("", "Client", "findMany", {})).toThrow(TenantViolation);
  });
});

describe("files", () => {
  it("accepts known types and refuses programs", () => { expect(typeForName("Brief.PDF")).toBe("application/pdf"); for (const n of ["run.exe", "page.html", "x.svg", "noextension"]) expect(typeForName(n)).toBeNull(); });
  it("checks the contents, not the name", () => {
    expect(contentMatchesType(new TextEncoder().encode("%PDF-1.7"), "application/pdf")).toBe(true);
    expect(contentMatchesType(new TextEncoder().encode("<script>alert(1)</script>"), "application/pdf")).toBe(false);
    expect(contentMatchesType(new TextEncoder().encode("MZ"), "image/png")).toBe(false);
  });
});

describe("input", () => {
  it("defuses spreadsheet formulas in exports", () => { const out = toCsv([["=HYPERLINK(1)", -5, 'a "b", c']]); expect(out).toContain("'=HYPERLINK(1)"); expect(out).toContain(",-5,"); expect(out).toContain('"a ""b"", c"'); });
  it("only follows redirects inside the app", () => { expect(safeNext("/app/x?y=1")).toBe("/app/x?y=1"); for (const bad of ["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)", null]) expect(safeNext(bad)).toBe("/app"); });
  it("reads mentions", () => { const body = "Hi @[Ada B](u1) and @[Bo](u2), @[Ada B](u1)"; expect(mentionIds(body)).toEqual(["u1", "u2"]); expect(plainMentions(body)).toBe("Hi @Ada B and @Bo, @Ada B"); });
  it("converts money and hours to whole numbers, and checks dates", () => {
    const p = projectSchema.parse({ name: "P", clientId: "c", description: "", status: "ACTIVE", budget: "1,250.50", startDate: "2027-01-02", deadline: "" }); expect(p.budget).toBe(125_050); expect(p.deadline).toBeNull();
    expect(projectSchema.safeParse({ name: "P", clientId: "c", description: "", status: "ACTIVE", budget: "1", startDate: "2027-02-02", deadline: "2027-01-02" }).success).toBe(false);
    expect(taskSchema.safeParse({ projectId: "p", title: " ", description: "", status: "TODO", priority: "LOW", assigneeId: "", milestoneId: "", dueDate: "", estimateHours: "1", shared: false }).success).toBe(false);
  });
  it("refuses invoices without lines, with negative prices or a discount above 100%", () => {
    const ok = { clientId: "c", projectId: "", issueDate: "2027-01-01", dueDate: "2027-01-15", notes: "", discountType: "PERCENT", discountValue: "10", tax: "20", items: [{ name: "Work", description: "", quantity: "1", unitPrice: "100" }] };
    expect(invoiceSchema.safeParse(ok).success).toBe(true);
    for (const bad of [{ items: [] }, { discountValue: "101" }, { items: [{ ...ok.items[0], unitPrice: "-5" }] }, { dueDate: "2026-12-01" }]) expect(invoiceSchema.safeParse({ ...ok, ...bad }).success).toBe(false);
  });
  it("asks for ten characters in a password", () => { expect(passwordLike.safeParse("short").success).toBe(false); expect(passwordLike.safeParse("long enough phrase").success).toBe(true); });
});
