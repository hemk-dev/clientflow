"use client";
import { Button } from "@/components/ui/button";
export function Failure({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = (error as { digest?: string } | null)?.digest;
  return (
    <div role="alert" className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="text-2xl font-semibold">This page could not load</h1>
      <p className="mt-2 text-muted-foreground">The problem has been logged. Try again, and if it keeps happening send us the code below.</p>
      {digest && <p className="mt-3 font-mono text-sm">{digest}</p>}
      <Button className="mt-6" onClick={() => retry()}>Try again</Button>
    </div>
  );
}
