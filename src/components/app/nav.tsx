"use client";
import { BarChart3, Building2, Check, ChevronsUpDown, CreditCard, FileText, FolderKanban, Gauge, LayoutList, Menu, Plus, ScrollText, Settings, SquareKanban, Users, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

// Icons cannot cross from server to client components, so they are named here.
const ICONS = { home: Gauge, clients: Building2, projects: FolderKanban, tasks: SquareKanban, files: FileText, invoices: CreditCard, team: UsersRound, reports: BarChart3, settings: Settings, orgs: Building2, users: Users, plans: LayoutList, audit: ScrollText };
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; exact?: boolean };

function Items({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="space-y-0.5">
      {items.map((i) => {
        const Icon = ICONS[i.icon], on = i.exact ? path === i.href : path === i.href || path.startsWith(`${i.href}/`);
        return (
          <Link key={i.href} href={i.href} onClick={onNavigate} aria-current={on ? "page" : undefined}
            className={cn("flex h-10 items-center gap-3 rounded-md px-3 text-[0.95rem] font-medium focus-visible:outline-marigold", on ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/6 hover:text-white")}>
            <Icon className={cn("size-[1.15rem]", on && "text-marigold")} strokeWidth={1.8} />{i.label}
          </Link>
        );
      })}
    </nav>
  );
}

export type OrgOption = { slug: string; name: string; portal: boolean };
function Switcher({ current, orgs }: { current: OrgOption; orgs: OrgOption[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Workspace: ${current.name}. Switch workspace`} className="flex w-full items-center gap-3 rounded-md border border-white/15 px-3 py-2 text-left text-white hover:bg-white/6 focus-visible:outline-marigold">
        <span className="min-w-0 flex-1 truncate font-semibold">{current.name}</span><ChevronsUpDown className="size-4 text-white/60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        {orgs.map((o) => <DropdownMenuItem key={o.slug} asChild><Link href={`/${o.portal ? "portal" : "app"}/${o.slug}`}><span className="min-w-0 flex-1 truncate">{o.name}{o.portal && <span className="text-muted-foreground"> (client portal)</span>}</span>{o.slug === current.slug && <Check />}</Link></DropdownMenuItem>)}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link href="/onboarding"><Plus />New workspace</Link></DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type Props = { items: NavItem[]; current?: OrgOption; orgs?: OrgOption[]; heading?: string; footer?: React.ReactNode };
function Body({ items, current, orgs, heading, footer, onNavigate }: Props & { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto bg-pine p-4">
      <Link href={items[0].href} onClick={onNavigate} className="px-2 pt-1 text-white focus-visible:outline-marigold"><Logo /></Link>
      {current && orgs ? <Switcher current={current} orgs={orgs} /> : heading ? <p className="px-3 text-sm font-semibold text-marigold">{heading}</p> : null}
      <Items items={items} onNavigate={onNavigate} />
      {footer && <div className="mt-auto">{footer}</div>}
    </div>
  );
}
export function Sidebar(props: Props) { return <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 lg:block"><Body {...props} /></aside>; }
export function MobileNav(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger aria-label="Open menu" className="grid size-10 place-items-center rounded-md hover:bg-muted lg:hidden"><Menu className="size-5" /></SheetTrigger>
      <SheetContent side="left" showCloseButton={false} aria-describedby={undefined} className="w-72 border-0 p-0"><SheetTitle className="sr-only">Menu</SheetTitle><Body {...props} onNavigate={() => setOpen(false)} /></SheetContent>
    </Sheet>
  );
}

/** Top navigation for the client portal. */
export function PortalTabs({ items }: { items: { href: string; label: string; exact?: boolean }[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="-mb-px flex gap-1 overflow-x-auto">
      {items.map((i) => {
        const on = i.exact ? path === i.href : path.startsWith(i.href);
        return <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={cn("border-b-2 px-3 py-3 text-[0.95rem] font-medium whitespace-nowrap", on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{i.label}</Link>;
      })}
    </nav>
  );
}
