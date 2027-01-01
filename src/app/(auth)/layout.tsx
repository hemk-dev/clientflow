import Link from "next/link";
import { Logo } from "@/components/app/logo";
export const metadata = { robots: { index: false } };
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-5 py-6 sm:px-10"><Link href="/" className="self-start rounded-md text-primary" aria-label="ClientFlow home"><Logo /></Link><main id="main" className="m-auto w-full max-w-sm py-12">{children}</main></div>
      <aside aria-hidden className="relative hidden overflow-hidden bg-pine text-white lg:block">
        <svg viewBox="0 0 800 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" fill="none" strokeWidth="92" strokeLinecap="round"><path d="M-80 430c300 0 330 190 560 190h400" stroke="#17392f" /><path d="M-80 860c230 0 300-90 385-152" stroke="var(--marigold)" /></svg>
        <p className="absolute top-16 right-12 left-12 font-display text-4xl leading-tight font-semibold tracking-tight text-balance xl:text-5xl">Your team on one side, your client on the other, the same project in between.</p>
      </aside>
    </div>
  );
}
