import Link from "next/link";
import { Logo } from "@/components/app/logo";
import { Button } from "@/components/ui/button";
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <><a href="#main" className="sr-only z-50 rounded-md bg-card px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <header className="sticky top-0 z-40 bg-pine text-white"><div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-6 sm:px-8"><Link href="/" aria-label="ClientFlow home" className="mr-auto rounded-md"><Logo /></Link><nav aria-label="Main" className="flex items-center gap-1 text-[0.95rem] font-medium sm:gap-3"><Link href="/#how" className="hidden rounded-md px-2 py-2 hover:underline md:block">How it works</Link><Link href="/#included" className="hidden rounded-md px-2 py-2 hover:underline md:block">What is included</Link><Link href="/pricing" className="rounded-md px-2 py-2 hover:underline">Pricing</Link><Link href="/login" className="rounded-md px-2 py-2 hover:underline">Sign in</Link></nav><Button asChild className="hidden bg-marigold text-pine hover:bg-[#f7c463] sm:inline-flex"><Link href="/register">Start free</Link></Button></div></header>
      <main id="main">{children}</main>
      <footer className="bg-pine text-white"><div className="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-14 sm:px-8 md:flex-row md:items-end md:justify-between"><div><Logo className="text-2xl" /><p className="mt-3 max-w-xs text-white/70">Client and project management for freelancers and agencies.</p></div><nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-3 font-medium"><Link href="/#how" className="hover:underline">How it works</Link><Link href="/pricing" className="hover:underline">Pricing</Link><Link href="/login" className="hover:underline">Sign in</Link><Link href="/register" className="hover:underline">Create an account</Link></nav></div></footer></>
  );
}
