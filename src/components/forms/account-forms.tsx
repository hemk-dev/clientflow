"use client";
import { useState } from "react";
import { changePasswordSchema, profileSchema } from "@/lib/validation";
import { NOTIFICATION_TYPES, prefFor, type NotificationType } from "@/lib/notification-types";
import { changePassword, savePrefs, updateProfile } from "@/server/actions/account";
import { useAction } from "./actions";
import { SelectField, ServerForm, Submit, TextField, useServerForm } from "./form";

export function ProfileForm({ user, zones }: { user: { name: string | null; title: string | null; phone: string | null; timezone: string }; zones: string[] }) {
  const state = useServerForm({ schema: profileSchema, defaults: { name: user.name ?? "", title: user.title ?? "", phone: user.phone ?? "", timezone: user.timezone }, action: (v) => updateProfile(v), success: "Profile saved" });
  return <ServerForm state={state}><div className="grid gap-4 sm:grid-cols-2"><TextField name="name" label="Name" autoComplete="name" /><TextField name="title" label="Title" autoComplete="organization-title" /><TextField name="phone" label="Phone" type="tel" autoComplete="tel" /><SelectField name="timezone" label="Time zone" options={zones.map((z) => ({ value: z, label: z.replaceAll("_", " ") }))} /></div><Submit>Save profile</Submit></ServerForm>;
}
export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const state = useServerForm({ schema: changePasswordSchema, defaults: { current: "", password: "" }, action: (v) => changePassword(v), success: "Password saved", onDone: (_, f) => f.reset() });
  return <ServerForm state={state}><div className="grid gap-4 sm:grid-cols-2">{hasPassword && <TextField name="current" label="Current password" type="password" autoComplete="current-password" />}<TextField name="password" label="New password" type="password" autoComplete="new-password" hint="At least 10 characters." /></div><Submit>{hasPassword ? "Change password" : "Set a password"}</Submit></ServerForm>;
}
export function PrefsForm({ prefs, emailOn }: { prefs: unknown; emailOn: boolean }) {
  const types = Object.keys(NOTIFICATION_TYPES) as NotificationType[];
  const [value, setValue] = useState(() => Object.fromEntries(types.map((t) => [t, prefFor(prefs, t)])));
  const { run } = useAction();
  const flip = (t: NotificationType, k: "inApp" | "email") => { const before = value, next = { ...value, [t]: { ...value[t], [k]: !value[t][k] } }; setValue(next); run(() => savePrefs(next), { failed: () => setValue(before) }); };
  return (
    <><table className="tbl"><thead><tr><th>Tell me when</th><th className="w-20 text-center!">In app</th><th className="w-20 text-center!">Email</th></tr></thead><tbody>{types.map((t) => <tr key={t}><td>{NOTIFICATION_TYPES[t].label}</td>{(["inApp", "email"] as const).map((k) => <td key={k} className="text-center"><input type="checkbox" className="size-5 accent-(--primary)" checked={value[t][k]} onChange={() => flip(t, k)} aria-label={`${NOTIFICATION_TYPES[t].label}: ${k === "inApp" ? "in app" : "email"}`} /></td>)}</tr>)}</tbody></table>
    {!emailOn && <p className="border-t px-4 py-3 text-sm text-muted-foreground">Email delivery is not connected on this site yet, so only in-app notifications arrive.</p>}</>
  );
}
