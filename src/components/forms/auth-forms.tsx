"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CURRENCIES } from "@/lib/labels";
import { createOrgSchema, emailOnlySchema, loginSchema, registerSchema, resetSchema } from "@/lib/validation";
import { createOrganization } from "@/server/actions/account";
import { googleSignIn, login, register, requestReset, resendVerification, resetPassword } from "@/server/actions/auth";
import { ActionButton } from "./actions";
import { SelectField, ServerForm, Submit, TextField, useServerForm } from "./form";

const withNext = (path: string, next?: string) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);
const wide = { size: "lg" as const, className: "w-full" };

export function GoogleButton({ next }: { next?: string }) {
  return <><form action={googleSignIn}><input type="hidden" name="next" value={next ?? ""} /><Button type="submit" variant="outline" {...wide}><svg viewBox="0 0 24 24" aria-hidden className="size-4.5"><path fill="#4285F4" d="M23 12.300c0-.8-.1-1.600-.2-2.300H12v4.500h6.200a5.300 5.300 0 0 1-2.300 3.400v2.900h3.700c2.200-2 3.400-5 3.400-8.500Z" /><path fill="#34A853" d="M12 23.500c3.100 0 5.700-1 7.600-2.800l-3.700-2.900c-1 .7-2.300 1.100-3.900 1.100-3 0-5.600-2-6.500-4.800H1.700v3A11.500 11.500 0 0 0 12 23.500Z" /><path fill="#FBBC05" d="M5.500 14.100a6.900 6.900 0 0 1 0-4.300v-3H1.700a11.500 11.500 0 0 0 0 10.300l3.800-3Z" /><path fill="#EA4335" d="M12 5c1.700 0 3.200.6 4.400 1.700l3.300-3.300A11.500 11.500 0 0 0 1.700 6.800l3.800 3C6.400 7 9 5 12 5Z" /></svg>Continue with Google</Button></form><p className="my-5 flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">or use your email</p></>;
}
export function Sent({ title, children }: { title: string; children: React.ReactNode }) {
  return <div role="status"><h1 className="text-3xl font-semibold">{title}</h1><div className="mt-3 space-y-5 text-muted-foreground">{children}</div></div>;
}

export function LoginForm({ next, email = "" }: { next?: string; email?: string }) {
  const router = useRouter(), [unverified, setUnverified] = useState(false);
  const state = useServerForm({
    schema: loginSchema, defaults: { email, password: "", next }, action: (v) => login(v), onDone: (d) => { router.replace(d.href); router.refresh(); },
    onFail: (r) => { const u = r.fieldErrors?.email === "unverified"; setUnverified(u); return u; },
  });
  return (
    <ServerForm state={state}>
      {unverified && <div role="alert" className="rounded-md bg-warn-bg px-3.5 py-3 text-[0.925rem] text-warn"><p>Confirm your email address first. The link is in your inbox.</p><ActionButton variant="outline" size="sm" className="mt-3" action={() => resendVerification({ email: state.form.getValues("email") })} success="New link sent">Send a new link</ActionButton></div>}
      <TextField name="email" label="Email" type="email" autoComplete="email" /><TextField name="password" label="Password" type="password" autoComplete="current-password" />
      <Link href="/forgot-password" className="link block text-sm">Forgot your password?</Link>
      <Submit {...wide}>Sign in</Submit>
      <p className="pt-2 text-center text-[0.95rem] text-muted-foreground">New here? <Link href={withNext("/register", next)} className="link">Create an account</Link></p>
    </ServerForm>
  );
}
export function RegisterForm({ next, email = "", inviteToken }: { next?: string; email?: string; inviteToken?: string }) {
  const [sent, setSent] = useState<string>(), router = useRouter();
  const state = useServerForm({
    schema: registerSchema, defaults: { name: "", email, password: "", inviteToken }, action: (v) => register(v),
    onDone: async (d, form) => {
      const v = form.getValues();
      if (!d.verified) { setSent(v.email); return; }
      const res = await login({ email: v.email, password: v.password, next });
      router.replace(res.ok ? res.data.href : withNext("/login", next)); router.refresh();
    },
  });
  if (sent) return <Sent title="Check your inbox"><p>We sent a link to <strong className="text-foreground">{sent}</strong>. Open it to confirm your address, then sign in. It works for 24 hours.</p><ActionButton variant="outline" action={() => resendVerification({ email: sent })} success="New link sent">Send it again</ActionButton></Sent>;
  return (
    <ServerForm state={state}>
      <TextField name="name" label="Your name" autoComplete="name" /><TextField name="email" label="Work email" type="email" autoComplete="email" readOnly={!!inviteToken} /><TextField name="password" label="Password" type="password" autoComplete="new-password" hint="At least 10 characters." />
      <Submit {...wide}>Create account</Submit>
      <p className="pt-2 text-center text-[0.95rem] text-muted-foreground">Already have an account? <Link href={withNext("/login", next)} className="link">Sign in</Link></p>
    </ServerForm>
  );
}
export function ForgotForm() {
  const [sent, setSent] = useState<string>();
  const state = useServerForm({ schema: emailOnlySchema, defaults: { email: "" }, action: (v) => requestReset(v), onDone: (_, f) => setSent(f.getValues("email")) });
  if (sent) return <Sent title="Check your inbox"><p>If <strong className="text-foreground">{sent}</strong> has an account, a reset link is on its way. It works for one hour.</p><Link href="/login" className="link">Back to sign in</Link></Sent>;
  return <><h1 className="text-3xl font-semibold">Reset your password</h1><p className="mt-2 mb-7 text-muted-foreground">Enter your email and we will send you a link.</p><ServerForm state={state}><TextField name="email" label="Email" type="email" autoComplete="email" /><Submit {...wide}>Send reset link</Submit><Link href="/login" className="link block text-center text-[0.95rem]">Back to sign in</Link></ServerForm></>;
}
export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const state = useServerForm({ schema: resetSchema, defaults: { token, password: "" }, action: (v) => resetPassword(v), onDone: () => router.replace("/login?reset=1") });
  return <ServerForm state={state}><TextField name="password" label="New password" type="password" autoComplete="new-password" hint="At least 10 characters. You will be signed out on every device." /><Submit {...wide}>Save password</Submit></ServerForm>;
}
export function CreateOrgForm() {
  const router = useRouter();
  const state = useServerForm({ schema: createOrgSchema, defaults: { name: "", currency: "USD" as (typeof CURRENCIES)[number] }, action: (v) => createOrganization(v), onDone: (d) => router.push(`/app/${d.slug}`) });
  return <ServerForm state={state}><TextField name="name" label="Workspace name" placeholder="Your business name" autoComplete="organization" hint="Clients see this on their portal and invoices." /><SelectField name="currency" label="Currency you invoice in" options={CURRENCIES.map((c) => ({ value: c, label: c }))} hint="You can change it until your first invoice." /><Submit {...wide}>Create workspace</Submit></ServerForm>;
}
