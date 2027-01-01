"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
export function SettingsTabs({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return <nav aria-label="Settings" className="mb-6 flex gap-1 overflow-x-auto border-b">{items.map((i) => <Link key={i.href} href={i.href} aria-current={path === i.href ? "page" : undefined} className={cn("-mb-px border-b-2 px-3 py-2.5 text-[0.95rem] font-medium whitespace-nowrap", path === i.href ? "border-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{i.label}</Link>)}</nav>;
}
