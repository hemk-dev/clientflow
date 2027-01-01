import Link from "next/link";
import { Logo } from "@/components/app/logo";
import { Button } from "@/components/ui/button";
export const metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center"><div className="max-w-md">
      <Logo className="text-primary" /><h1 className="mt-8 text-3xl font-semibold">We could not find that page</h1>
      <p className="mt-3 text-muted-foreground">It may have been moved or deleted, or your account does not have access to it.</p>
      <Button asChild className="mt-6"><Link href="/app">Go to your workspace</Link></Button>
    </div></main>
  );
}
