"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { createContext, useContext, useId } from "react";
import { FormProvider, get, useForm, useFormContext, type DefaultValues, type FieldValues, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/utils";

type Options<V extends FieldValues, T> = {
  schema: z.ZodType<unknown, V>; defaults: DefaultValues<V>; action: (values: V) => Promise<ActionResult<T>>;
  onDone?: (data: T, form: UseFormReturn<V>) => void; success?: string; onFail?: (r: Extract<ActionResult, { ok: false }>) => boolean | void;
};

/** React Hook Form on the client, the same Zod schema again on the server, and server field errors shown in place. */
export function useServerForm<V extends FieldValues, T>({ schema, defaults, action, onDone, success, onFail }: Options<V, T>) {
  // The server parses the raw input itself, so the resolver's transformed output is only used for validation.
  const form = useForm<V>({ resolver: zodResolver(schema as never) as never, defaultValues: defaults });
  const submit = form.handleSubmit(async () => {
    const res = await action(form.getValues()).catch((): ActionResult<T> => ({ ok: false, code: "NETWORK", error: "Could not reach the server. Check your connection and try again." }));
    if (res.ok) { if (success) toast.success(success); onDone?.(res.data, form); return; }
    if (onFail?.(res)) return;
    const entries = Object.entries(res.fieldErrors ?? {});
    entries.forEach(([name, message], i) => form.setError(name as never, { message }, { shouldFocus: i === 0 }));
    form.setError("root.server", { message: res.error });
  });
  return { form, submit, busy: form.formState.isSubmitting };
}

const Busy = createContext(false);
export function ServerForm<V extends FieldValues>({ state, children, className }: { state: { form: UseFormReturn<V>; submit: (e?: React.BaseSyntheticEvent) => Promise<void>; busy: boolean }; children: React.ReactNode; className?: string }) {
  const message = (get(state.form.formState.errors, "root.server") as { message?: string } | undefined)?.message;
  return (
    <FormProvider {...state.form}>
      <Busy.Provider value={state.busy}>
        <form onSubmit={(e) => { e.stopPropagation(); state.form.clearErrors("root.server" as never); void state.submit(e); }} noValidate className={cn("space-y-4", className)}>
          {message && <p role="alert" className="rounded-md bg-bad-bg px-3.5 py-2.5 text-[0.925rem] text-bad">{message}</p>}
          {children}
        </form>
      </Busy.Provider>
    </FormProvider>
  );
}

export function Submit({ children, ...props }: React.ComponentProps<typeof Button>) {
  const busy = useContext(Busy);
  return <Button type="submit" disabled={busy} {...props}>{busy && <LoaderCircle className="animate-spin" />}{children}</Button>;
}

type FieldProps = { name: string; label: string; hint?: React.ReactNode; className?: string; hideLabel?: boolean };
function useField(name: string) {
  const { register, formState } = useFormContext(), fid = useId();
  const error = (get(formState.errors, name) as { message?: string } | undefined)?.message;
  return { register, error, fid, aria: { id: fid, "aria-invalid": !!error || undefined, "aria-describedby": `${fid}-note` } };
}
function Wrap({ fid, label, hint, error, className, hideLabel, children }: Omit<FieldProps, "name"> & { fid: string; error?: string; children: React.ReactNode }) {
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={fid} className={hideLabel ? "sr-only" : "mb-1.5 block text-sm font-semibold"}>{label}</label>
      {children}
      <div id={`${fid}-note`} className={cn("text-sm", (error || hint) && "mt-1.5", error ? "text-bad" : "text-muted-foreground")}>{error ?? hint}</div>
    </div>
  );
}

export function TextField({ name, label, hint, className, hideLabel, ...input }: FieldProps & Omit<React.ComponentProps<"input">, "name">) {
  const f = useField(name);
  return <Wrap {...{ label, hint, className, hideLabel }} fid={f.fid} error={f.error}><input className="field" {...input} {...f.register(name)} {...f.aria} /></Wrap>;
}
export function AreaField({ name, label, hint, className, hideLabel, ...input }: FieldProps & Omit<React.ComponentProps<"textarea">, "name">) {
  const f = useField(name);
  return <Wrap {...{ label, hint, className, hideLabel }} fid={f.fid} error={f.error}><textarea rows={4} className="field resize-y" {...input} {...f.register(name)} {...f.aria} /></Wrap>;
}
export function SelectField({ name, label, hint, className, hideLabel, options, ...input }: FieldProps & { options: { value: string; label: string }[] } & Omit<React.ComponentProps<"select">, "name">) {
  const f = useField(name);
  return <Wrap {...{ label, hint, className, hideLabel }} fid={f.fid} error={f.error}><select className="field" {...input} {...f.register(name)} {...f.aria}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Wrap>;
}
export function CheckField({ name, label, hint, className }: FieldProps) {
  const f = useField(name);
  return (
    <label className={cn("flex items-start gap-2.5 text-[0.925rem]", className)}>
      <input type="checkbox" className="mt-0.5 size-4.5 shrink-0 accent-(--primary)" {...f.register(name)} id={f.fid} />
      <span><span className="font-medium">{label}</span>{hint && <span className="block text-sm text-muted-foreground">{hint}</span>}</span>
    </label>
  );
}
