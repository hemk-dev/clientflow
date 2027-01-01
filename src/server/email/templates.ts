import { money, date } from "@/lib/format";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
type Body = { title: string; lines: string[]; cta?: { label: string; url: string }; footer?: string };

/** Every value is escaped here, so callers pass plain text. */
export function layout({ title, lines, cta, footer }: Body) {
  return `<!doctype html><html><body style="margin:0;background:#f1f4f3;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#15231f">
<table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #dbe3e0;border-radius:10px"><tr><td style="padding:32px">
<p style="margin:0 0 24px;font-weight:700;font-size:15px;color:#0d5c48">ClientFlow</p>
<h1 style="margin:0 0 16px;font-size:21px;line-height:1.3">${esc(title)}</h1>
${lines.map((l) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#3d4b46">${esc(l)}</p>`).join("")}
${cta ? `<p style="margin:24px 0"><a href="${esc(cta.url)}" style="background:#0d5c48;color:#fff;text-decoration:none;padding:12px 20px;border-radius:7px;font-weight:600;font-size:15px;display:inline-block">${esc(cta.label)}</a></p>
<p style="margin:0;font-size:12px;line-height:1.5;color:#6a7773;word-break:break-all">If the button does not work, open ${esc(cta.url)}</p>` : ""}
${footer ? `<p style="margin:20px 0 0;font-size:12px;color:#6a7773">${esc(footer)}</p>` : ""}
</td></tr></table></body></html>`;
}

export const mail = {
  verify: (name: string, url: string) => ({ subject: "Confirm your email address", html: layout({ title: `Welcome, ${name}`, lines: ["Confirm this address to finish creating your account. The link works for 24 hours."], cta: { label: "Confirm email", url }, footer: "If you did not sign up, ignore this email." }) }),
  existing: (url: string) => ({ subject: "You already have a ClientFlow account", html: layout({ title: "You already have an account", lines: ["Someone, probably you, tried to sign up with this address. Sign in instead, or reset your password if you have forgotten it."], cta: { label: "Sign in", url } }) }),
  reset: (url: string) => ({ subject: "Reset your password", html: layout({ title: "Reset your password", lines: ["Choose a new password with the button below. The link works for one hour, and only once."], cta: { label: "Choose a new password", url }, footer: "If you did not ask for this, ignore this email. Your password has not changed." }) }),
  invite: (org: string, inviter: string, role: string, url: string) => ({ subject: `${inviter} invited you to ${org}`, html: layout({ title: `Join ${org} on ClientFlow`, lines: [role === "Client" ? `${inviter} has opened a client portal for you, where you can follow projects, approve work and pay invoices.` : `${inviter} invited you to work with the team as ${role}.`, "The invitation expires in 7 days."], cta: { label: "Accept invitation", url } }) }),
  notice: (title: string, body: string | null, url: string) => ({ subject: title, html: layout({ title, lines: body ? [body] : [], cta: { label: "Open in ClientFlow", url }, footer: "You can choose which emails you get in your account settings." }) }),
  invoice: (o: { org: string; number: string; total: number; due: Date; currency: string; url: string; kind: "new" | "reminder" | "overdue" }) => {
    const amount = money(o.total, o.currency);
    const title = { new: `Invoice ${o.number} from ${o.org}`, reminder: `Invoice ${o.number} is due ${date(o.due)}`, overdue: `Invoice ${o.number} is overdue` }[o.kind];
    return { subject: title, html: layout({ title, lines: [`Amount due: ${amount}`, `Due date: ${date(o.due, "long")}`, o.kind === "overdue" ? "If you have already paid, please ignore this reminder." : "You can view, download and pay the invoice online."], cta: { label: "View invoice", url: o.url } }) };
  },
};
