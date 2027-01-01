"use client";
import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/action-result";

/** Runs a server action from an event, with a pending flag and error toasts. */
export function useAction() {
  const [pending, start] = useTransition();
  const run = <T,>(fn: () => Promise<ActionResult<T>>, o: { success?: string; then?: (data: T) => void; failed?: () => void } = {}) => start(async () => {
    const res = await fn().catch((): ActionResult<T> => ({ ok: false, code: "NETWORK", error: "Could not reach the server. Check your connection and try again." }));
    if (!res.ok) { toast.error(res.error); o.failed?.(); return; }
    if (o.success) toast.success(o.success);
    o.then?.(res.data);
  });
  return { pending, run };
}

type Btn = Omit<React.ComponentProps<typeof Button>, "onClick">;
/** Follows `{ url }` or `{ href }` when the action returns one. */
function useFollow(to?: string) {
  const router = useRouter();
  return (data: unknown) => {
    const d = data as { url?: string | null; href?: string } | null;
    if (d?.url) window.location.assign(d.url);
    else if (d?.href || to) router.push((d?.href ?? to)!);
  };
}

export function ActionButton({ action, success, to, children, ...btn }: Btn & { action: () => Promise<ActionResult<unknown>>; success?: string; to?: string }) {
  const { pending, run } = useAction(), follow = useFollow(to);
  return <Button type="button" disabled={pending} {...btn} onClick={() => run(action, { success, then: follow })}>{pending && <LoaderCircle className="animate-spin" />}{children}</Button>;
}

export function ConfirmButton({ action, success, to, title, description, confirm, safe, children, ...btn }: Btn & { action: () => Promise<ActionResult<unknown>>; success?: string; to?: string; /** Nothing is lost, so the button is not red. */ safe?: boolean; title: string; description: string; confirm: string }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction(), follow = useFollow(to);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild><Button type="button" {...btn}>{children}</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{safe ? "Not now" : "Keep as is"}</AlertDialogCancel>
          <Button variant={safe ? "default" : "destructive"} disabled={pending} onClick={() => run(action, { success, then: (d) => { setOpen(false); follow(d); } })}>{pending && <LoaderCircle className="animate-spin" />}{confirm}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function FormDialog({ trigger, title, description, children, wide }: { trigger: React.ReactNode; title: string; description?: string; children: (close: () => void) => React.ReactNode; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={wide ? "sm:max-w-2xl" : undefined} {...(description ? {} : { "aria-describedby": undefined })}>
        <DialogHeader className="text-left"><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader>
        {children(() => setOpen(false))}
      </DialogContent>
    </Dialog>
  );
}
