import { expect, test, type Browser, type Page } from "@playwright/test";

const PASSWORD = "a-long-test-phrase";
test.describe.configure({ mode: "serial" });
let owner: Page, client: Page, base = "", projectUrl = "", invoiceUrl = "";
const tab = async (browser: Browser) => {
  const page = await (await browser.newContext()).newPage();
  page.on("console", (m) => { if (m.type() === "error" && !/status of 4\d\d/.test(m.text())) throw new Error(`Console: ${m.text()}`); });
  page.on("pageerror", (e) => { throw e; });
  return page;
};
/** Opens the newest email to this address and returns the first link in it. */
async function mailLink(page: Page, to: string, subject: RegExp) {
  const p = await page.context().newPage();
  let href = "";
  await expect(async () => {
    await p.goto("/dev/mailbox");
    await p.getByRole("link").filter({ hasText: to }).filter({ hasText: subject }).first().click();
    await p.waitForURL(/id=/);
    href = (await p.frameLocator("iframe").getByRole("link").first().getAttribute("href"))!;
    expect(href).toContain("http");
  }).toPass({ timeout: 15_000 });
  await p.close();
  return href;
}
async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login"); await page.getByLabel("Email").fill(email); await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click(); await page.waitForURL((u) => u.pathname !== "/login");
}
/** Pages stream, so the status may already be 200. What counts is that nothing but the not-found page arrives. */
const hidden = async (page: Page, url: string) => { await page.goto(url); await expect(page.getByRole("heading", { level: 1 }), url).toContainText(/could not find|not find|not found/i); await expect(page.getByText(/Cafe website|1,650/)).toHaveCount(0); };
const pick = (page: Page, label: string, option: string | RegExp) => page.getByLabel(label, { exact: true }).locator("option").filter({ hasText: option }).first().getAttribute("value").then((v) => page.getByLabel(label, { exact: true }).selectOption(v!));

test.beforeAll(async ({ browser }) => { owner = await tab(browser); client = await tab(browser); });

test("signs up, confirms the address and opens a workspace", async () => {
  await owner.goto("/"); await owner.getByRole("link", { name: "Start free" }).first().click();
  await owner.getByLabel("Your name").fill("Olive Owner"); await owner.getByLabel("Work email").fill("olive@e2e.test"); await owner.getByLabel("Password").fill("short"); await owner.getByRole("button", { name: "Create account" }).click();
  await expect(owner.getByText("Use at least 10 characters")).toBeVisible();
  await owner.getByLabel("Password").fill(PASSWORD); await owner.getByRole("button", { name: "Create account" }).click(); await expect(owner.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await owner.goto("/login"); await owner.getByLabel("Email").fill("olive@e2e.test"); await owner.getByLabel("Password", { exact: true }).fill(PASSWORD); await owner.getByRole("button", { name: "Sign in" }).click();
  await expect(owner.getByText("Confirm your email address first")).toBeVisible();
  await owner.goto(await mailLink(owner, "olive@e2e.test", /confirm/i)); await owner.getByRole("button", { name: "Confirm email" }).click(); await expect(owner.getByText("Your email is confirmed")).toBeVisible();
  await signIn(owner, "olive@e2e.test"); await owner.waitForURL("**/onboarding");
  await owner.getByLabel("Workspace name").fill("Olive Studio"); await owner.getByRole("button", { name: "Create workspace" }).click(); await owner.waitForURL("**/app/olive-studio"); base = "/app/olive-studio";
  await expect(owner.getByRole("heading", { level: 1 })).toContainText("Olive");
});

test("adds a client and a project with a milestone and a deliverable", async () => {
  await owner.goto(`${base}/clients/new`); await owner.getByLabel("Contact name").fill("Cleo Client"); await owner.getByLabel("Company").fill("Cleo Cafe"); await owner.getByLabel("Email").fill("cleo@e2e.test"); await owner.getByRole("button", { name: "Add client" }).click();
  await expect(owner.getByRole("heading", { level: 1, name: "Cleo Cafe" })).toBeVisible();
  await owner.getByRole("link", { name: "New project" }).click(); await owner.getByLabel("Project name").fill("Cafe website"); await pick(owner, "Client", "Cleo Cafe"); await pick(owner, "Status", "Active"); await owner.getByLabel(/^Budget/).fill("5,000"); await owner.getByRole("button", { name: "Create project" }).click();
  await expect(owner.getByRole("heading", { level: 1, name: "Cafe website" })).toBeVisible(); projectUrl = new URL(owner.url()).pathname;
  await owner.goto(`${projectUrl}?tab=milestones`); await owner.getByRole("button", { name: "Milestone", exact: true }).first().click(); await owner.getByRole("dialog").getByLabel("Milestone").fill("Design"); await owner.getByRole("button", { name: "Save milestone" }).click(); await expect(owner.getByRole("dialog")).toBeHidden();
  await owner.getByRole("button", { name: "Deliverable", exact: true }).first().click(); await owner.getByRole("dialog").getByLabel("Deliverable", { exact: true }).fill("Homepage"); await pick(owner, "Milestone", "Design"); await owner.getByRole("button", { name: "Save deliverable" }).click(); await expect(owner.getByRole("dialog")).toBeHidden();
  await expect(owner.getByText("Homepage").first()).toBeVisible();
});

test("adds tasks and moves one across the board by mouse and by keyboard", async () => {
  for (const title of ["Write the copy", "Choose the photos"]) {
    await owner.goto(`${base}/tasks`); await owner.getByRole("button", { name: "New task" }).click(); const d = owner.getByRole("dialog");
    await d.getByLabel("Task", { exact: true }).fill(title); await pick(owner, "Project", "Cafe website"); await d.getByRole("button", { name: "Add task" }).click(); await expect(d).toBeHidden(); await expect(owner.getByText(title)).toBeVisible();
  }
  const review = owner.getByRole("region", { name: "Review" }), card = owner.getByRole("group").filter({ hasText: "Write the copy" });
  const from = (await card.boundingBox())!, to = (await review.boundingBox())!;
  await owner.mouse.move(from.x + 40, from.y + 12); await owner.mouse.down(); await owner.mouse.move(from.x + 80, from.y + 30, { steps: 4 }); await owner.mouse.move(to.x + to.width / 2, to.y + 90, { steps: 12 }); await owner.mouse.up();
  await expect(review.getByText("Write the copy")).toBeVisible(); await owner.waitForLoadState("networkidle"); await owner.reload(); await expect(review.getByText("Write the copy")).toBeVisible();
  await owner.getByRole("group").filter({ hasText: "Choose the photos" }).focus(); await owner.keyboard.press("Space"); await owner.waitForTimeout(200); await owner.keyboard.press("ArrowRight"); await owner.waitForTimeout(300); await owner.keyboard.press("Space"); await owner.waitForLoadState("networkidle"); await owner.reload();
  await expect(owner.getByRole("region", { name: "To do" }).getByText("Choose the photos")).toBeHidden();
});

test("uploads a file, and refuses one whose contents do not match its name", async () => {
  await owner.goto(`${projectUrl}?tab=files`, { waitUntil: "networkidle" });
  await owner.getByLabel("Choose files").setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<html>not a picture</html>") }); await expect(owner.getByText("do not match its type").first()).toBeVisible();
  await owner.getByLabel("Choose files").setInputFiles({ name: "margins.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") }); await expect(owner.getByText("margins.pdf").first()).toBeVisible();
});

test("invites the client, who joins the portal", async () => {
  await owner.goto(`${base}/clients`); await owner.getByRole("link", { name: "Cleo Cafe" }).click(); await owner.getByRole("button", { name: "Invite" }).click(); const d = owner.getByRole("dialog");
  await d.getByLabel("Their email").fill("cleo@e2e.test"); await d.getByRole("button", { name: "Send invitation" }).click(); await expect(d).toBeHidden();
  await client.goto(await mailLink(owner, "cleo@e2e.test", /Olive Studio/)); await client.getByLabel("Your name").fill("Cleo Client"); await client.getByLabel("Password").fill(PASSWORD); await client.getByRole("button", { name: "Create account" }).click();
  await client.getByRole("button", { name: "Accept invitation" }).click(); await client.waitForURL("**/portal/olive-studio"); await expect(client.getByRole("heading", { level: 1 })).toContainText("Cleo");
});

test("keeps the client out of everything that is not theirs", async () => {
  await client.goto(`${base}/invoices`); await expect(client).toHaveURL(/\/portal\/olive-studio$/);
  await client.goto(projectUrl.replace("/app/", "/portal/") + "?tab=tasks"); await expect(client.getByText("No shared tasks")).toBeVisible();
  await client.goto(projectUrl.replace("/app/", "/portal/") + "?tab=files"); await expect(client.getByText("No files yet")).toBeVisible(); await expect(client.getByText("margins.pdf")).toHaveCount(0);
  expect((await client.request.get("/api/orgs/olive-studio/reports/monthly")).status()).toBe(403); expect((await client.goto("/admin"))!.status()).toBe(404);
});

test("sends work for review, and the client approves it", async () => {
  await owner.goto(`${projectUrl}?tab=milestones`); await owner.getByText("Homepage").first().click(); await owner.getByRole("button", { name: /Send for approval/i }).first().click(); await expect(owner.getByText("Awaiting approval").first()).toBeVisible();
  await client.goto("/portal/olive-studio"); await expect(client.getByText("Homepage is ready to review")).toBeVisible(); await client.getByRole("link", { name: "Review", exact: true }).click(); await client.getByPlaceholder(/Write a comment/).fill("Lovely, thank you."); await client.getByRole("button", { name: "Send" }).click(); await expect(client.getByText("Lovely, thank you.")).toBeVisible();
  await client.getByRole("button", { name: "Approve" }).click(); await client.getByRole("alertdialog").getByRole("button", { name: /Approve/ }).click(); await expect(client.getByText("Approved", { exact: true }).first()).toBeVisible();
  await owner.goto(projectUrl); await owner.getByRole("button", { name: /^Notifications/ }).click(); await expect(owner.getByRole("menu").getByText(/approved/i).first()).toBeVisible(); await owner.keyboard.press("Escape");
});

test("sends an invoice, the client downloads it, and the payment shows on both sides", async () => {
  await owner.goto(`${base}/invoices/new`); await pick(owner, "Client", "Cleo Cafe"); await owner.getByPlaceholder("Service").fill("Website"); await owner.getByPlaceholder(/^Price/).fill("1500"); await owner.getByLabel("Tax (%)").fill("10"); await expect(owner.getByText("$1,650.00").first()).toBeVisible(); await owner.getByRole("button", { name: "Create draft" }).click();
  await expect(owner.getByRole("heading", { level: 1, name: "INV-0001" })).toBeVisible(); invoiceUrl = new URL(owner.url()).pathname; const portalInvoice = invoiceUrl.replace("/app/", "/portal/");
  await hidden(client, portalInvoice);
  await owner.getByRole("button", { name: /^Send/ }).click(); const ask = owner.getByRole("alertdialog"); if (await ask.isVisible().catch(() => false)) await ask.getByRole("button", { name: /Send/ }).click(); await expect(owner.getByText("Sent", { exact: true }).first()).toBeVisible();
  await client.goto(portalInvoice); await expect(client.getByText("$1,650.00").first()).toBeVisible(); const pdf = await client.request.get(`/api/orgs/olive-studio/invoices/${invoiceUrl.split("/").pop()}/pdf`); expect(pdf.headers()["content-type"]).toContain("application/pdf"); expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  await owner.getByRole("button", { name: "Record payment" }).click(); await owner.getByRole("dialog").getByRole("button", { name: "Record payment" }).click(); await expect(owner.getByText("Paid", { exact: true }).first()).toBeVisible();
  await client.reload(); await expect(client.getByText("Paid", { exact: true }).first()).toBeVisible(); await owner.goto(`${base}/reports`); await expect(owner.getByText("$1,650").first()).toBeVisible();
});

test("keeps a second organization apart, by page, file and API", async ({ browser }) => {
  const rival = await tab(browser); await rival.goto("/register"); await rival.getByLabel("Your name").fill("Rex Rival"); await rival.getByLabel("Work email").fill("rex@e2e.test"); await rival.getByLabel("Password").fill(PASSWORD); await rival.getByRole("button", { name: "Create account" }).click(); await expect(rival.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await rival.goto(await mailLink(owner, "rex@e2e.test", /confirm/i)); await rival.getByRole("button", { name: "Confirm email" }).click(); await signIn(rival, "rex@e2e.test"); await rival.getByLabel("Workspace name").fill("Rex Works"); await rival.getByRole("button", { name: "Create workspace" }).click(); await rival.waitForURL("**/app/rex-works");
  for (const url of [base, projectUrl, invoiceUrl, projectUrl.replace("olive-studio", "rex-works"), invoiceUrl.replace("olive-studio", "rex-works")]) await hidden(rival, url);
  const inv = invoiceUrl.split("/").pop(); for (const org of ["olive-studio", "rex-works"]) expect((await rival.request.get(`/api/orgs/${org}/invoices/${inv}/pdf`)).status()).toBe(404);
  await rival.context().close();
});

test("resets a password, which signs out every device", async ({ browser }) => {
  const p = await tab(browser); await p.goto("/forgot-password"); await p.getByLabel("Email").fill("cleo@e2e.test"); await p.getByRole("button", { name: "Send reset link" }).click(); await expect(p.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await p.goto(await mailLink(owner, "cleo@e2e.test", /password/i)); await p.getByLabel("New password").fill("another-long-phrase"); await p.getByRole("button", { name: "Save password" }).click(); await expect(p.getByText("Your password is changed")).toBeVisible();
  await client.goto("/portal/olive-studio"); await expect(client).toHaveURL(/\/login/); await signIn(p, "cleo@e2e.test", "another-long-phrase"); await expect(p).toHaveURL(/portal/); await p.context().close();
});

test("lets the platform admin suspend and restore an organization", async ({ browser }) => {
  const admin = await tab(browser); await signIn(admin, "admin@e2e.test", "platform-admin-1"); await expect(admin).toHaveURL(/\/admin$/);
  const set = async (status: string) => { await admin.goto("/admin/organizations"); await admin.getByRole("link", { name: "Olive Studio" }).click(); await pick(admin, "Status", status); await admin.getByLabel("Reason").fill("Payment check"); await admin.getByRole("button", { name: "Update status" }).click(); await expect(admin.getByText("Status updated")).toBeVisible(); };
  await set("Suspended"); await owner.goto(base); await expect(owner.getByRole("heading", { name: "Olive Studio is not active" })).toBeVisible(); await expect(owner.getByText("Payment check")).toBeVisible();
  await set("Active"); await owner.goto(base); await expect(owner.getByRole("heading", { level: 1 })).toContainText("Olive"); await admin.goto("/admin/audit"); await expect(admin.getByText(/Olive Studio/).first()).toBeVisible(); await admin.context().close();
});

test("sends visitors who are not signed in to the sign-in page", async ({ browser }) => {
  const p = await tab(browser); for (const u of [base, "/portal/olive-studio", "/admin", "/account"]) { await p.goto(u); await expect(p).toHaveURL(/\/login\?next=/); }
  expect((await p.request.get("/api/notifications")).status()).toBe(401); await p.context().close();
});
