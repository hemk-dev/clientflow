import "server-only";
import { deliver, type Mail } from "../email";
import { inngest } from "./client";
import { cleanUp, markOverdue, notifyDeadlines, notifyTrials, sendInvoiceReminders } from "./tasks";

const sendMailJob = inngest.createFunction({ id: "mail-send", retries: 4, triggers: [{ event: "mail/send" }] }, async ({ event, step }) => {
  await step.run("deliver", () => deliver(event.data as Mail));
});

// Separate steps: a failure in one is retried alone and does not repeat the others.
const daily = inngest.createFunction({ id: "daily", retries: 3, concurrency: 1, triggers: [{ cron: "0 7 * * *" }] }, async ({ step }) => ({
  overdue: await step.run("mark-overdue", markOverdue),
  reminders: await step.run("invoice-reminders", sendInvoiceReminders),
  deadlines: await step.run("deadlines", notifyDeadlines),
  trials: await step.run("trials", notifyTrials),
  cleaned: await step.run("clean-up", cleanUp),
}));

export const functions = [sendMailJob, daily];
