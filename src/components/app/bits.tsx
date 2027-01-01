import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Tone } from "@/lib/labels";
import { cn, initials } from "@/lib/utils";

const TONES: Record<Tone, string> = {
  neutral: "bg-neutral-bg text-neutral", info: "bg-info-bg text-info", good: "bg-good-bg text-good", warn: "bg-warn-bg text-warn", bad: "bg-bad-bg text-bad", accent: "bg-review-bg text-review",
};
export function Status({ meta, className }: { meta: { label: string; tone: Tone }; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", TONES[meta.tone], className)}>{meta.label}</span>;
}

const TINTS = ["#1f6f5c", "#8a4b1f", "#35568f", "#7a3568", "#5b6420", "#2c6577"];
const tintFor = (s: string) => TINTS[[...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];

type PersonLike = { name?: string | null; email?: string | null; image?: string | null } | null | undefined;
export const displayName = (p: PersonLike) => p?.name || p?.email || "Someone";

export function Face({ person, size = 28, className }: { person: PersonLike; size?: number; className?: string }) {
  const name = displayName(person), style = { width: size, height: size, fontSize: size * 0.38 };
  return person?.image
    // eslint-disable-next-line @next/next/no-img-element -- tiny third-party avatars gain nothing from the optimizer
    ? <img src={person.image} alt="" title={name} referrerPolicy="no-referrer" className={cn("shrink-0 rounded-full object-cover", className)} style={style} />
    : <span aria-hidden title={name} className={cn("inline-grid shrink-0 place-items-center rounded-full font-semibold text-white select-none", className)} style={{ ...style, background: tintFor(name) }}>{initials(name)}</span>;
}
export function Faces({ people, max = 4 }: { people: PersonLike[]; max?: number }) {
  if (!people.length) return <span className="text-sm text-muted-foreground">Nobody yet</span>;
  return (
    <span className="flex items-center" aria-label={people.map(displayName).join(", ")} role="img">
      {people.slice(0, max).map((p, i) => <Face key={i} person={p} className={cn("ring-2 ring-card", i > 0 && "-ml-2")} />)}
      {people.length > max && <span className="ml-1.5 text-xs font-medium text-muted-foreground">+{people.length - max}</span>}
    </span>
  );
}

export function PageHeader({ title, description, back, children, meta }: { title: React.ReactNode; description?: React.ReactNode; back?: { href: string; label: string }; children?: React.ReactNode; meta?: React.ReactNode }) {
  return (
    <header className="mb-6">
      {back && <Link href={back.href} className="mb-3 -ml-1 inline-flex items-center gap-0.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ChevronLeft className="size-4" />{back.label}</Link>}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 max-w-3xl">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><h1 className="text-2xl font-semibold break-words sm:text-[1.75rem] sm:leading-tight">{title}</h1>{meta}</div>
          {description && <div className="mt-1.5 text-[0.95rem] text-muted-foreground">{description}</div>}
        </div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </header>
  );
}

export function Panel({ title, action, children, className, flush, id }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean; id?: string }) {
  return (
    <section id={id} className={cn("panel min-w-0", className)}>
      {(title || action) && <div className="flex min-h-14 items-center justify-between gap-3 border-b px-5 py-3"><h2 className="text-base font-semibold">{title}</h2>{action}</div>}
      <div className={flush ? "overflow-x-auto" : "p-5"}>{children}</div>
    </section>
  );
}

export function Empty({ icon: Icon, title, children, action, as: Title = "p" }: { icon: LucideIcon; title: string; as?: "p" | "h1"; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <Icon className="mb-4 size-7 text-primary" strokeWidth={1.6} aria-hidden />
      <Title className="font-display text-lg font-semibold">{title}</Title>
      {children && <p className="mt-1 max-w-sm text-[0.95rem] text-muted-foreground">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Bar({ value, label, tone = "good" }: { value: number; label: string; tone?: "good" | "warn" | "bad" }) {
  const v = Math.min(100, Math.max(0, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-bg">
      <div className={cn("h-full origin-left rounded-full", { good: "bg-chart-1", warn: "bg-chart-2", bad: "bg-destructive" }[tone])} style={{ width: `${v}%` }} />
    </div>
  );
}

export function Figure({ label, value, note, href, alert }: { label: string; value: React.ReactNode; note?: React.ReactNode; href?: string; alert?: boolean }) {
  const body = (
    <>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-semibold tracking-tight">{value}</dd>
      {note && <dd className={cn("mt-1 text-sm", alert ? "font-semibold text-bad" : "text-muted-foreground")}>{note}</dd>}
    </>
  );
  const cls = "block min-w-0 bg-card px-4 py-4 sm:px-5";
  return href ? <Link href={href} className={cn(cls, "transition-colors hover:bg-muted/60")}><div>{body}</div></Link> : <div className={cls}>{body}</div>;
}
/** One ruled strip rather than a row of separate cards. */
export function Figures({ children, className }: { children: React.ReactNode; className?: string }) {
  return <dl className={cn("panel mb-6 grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-4", className)}>{children}</dl>;
}

export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return <dl className="space-y-3.5 text-[0.925rem]">{items.map(([k, v]) => <div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="mt-0.5 break-words">{v || "—"}</dd></div>)}</dl>;
}

type SP = Record<string, string | string[] | undefined>;
export function withParams(base: string, sp: SP, patch: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...sp, ...patch })) { const one = Array.isArray(v) ? v[0] : v; if (one) q.set(k, one); }
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

export function Pager({ base, sp, page, pages, total }: { base: string; sp: SP; page: number; pages: number; total: number }) {
  if (pages <= 1) return null;
  const cls = "inline-flex h-9 items-center gap-1 rounded-md border bg-card px-3 text-sm font-medium hover:bg-muted";
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3 text-sm text-muted-foreground">
      <span>Page {page} of {pages}, {total} in total</span>
      <span className="flex gap-2">
        {page > 1 && <Link className={cls} href={withParams(base, sp, { page: String(page - 1) })}><ChevronLeft className="size-4" />Previous</Link>}
        {page < pages && <Link className={cls} href={withParams(base, sp, { page: String(page + 1) })}>Next<ChevronRight className="size-4" /></Link>}
      </span>
    </nav>
  );
}

export function SortTh({ base, sp, column, sort, dir, children, className }: { base: string; sp: SP; column: string; sort: string; dir: "asc" | "desc"; children: React.ReactNode; className?: string }) {
  const on = sort === column;
  return (
    <th className={className} aria-sort={on ? (dir === "asc" ? "ascending" : "descending") : undefined}>
      <Link href={withParams(base, sp, { sort: column, dir: on && dir === "asc" ? "desc" : "asc", page: undefined })} className={cn("hover:text-foreground", on && "text-foreground")}>
        {children}<span aria-hidden className={cn("ml-1", !on && "opacity-0")}>{dir === "asc" ? "↑" : "↓"}</span>
      </Link>
    </th>
  );
}

export function TabLinks({ base, tabs, active }: { base: string; tabs: { key: string; label: string; count?: number }[]; active: string }) {
  return (
    <nav aria-label="Sections" className="mb-6 flex gap-1 overflow-x-auto border-b">
      {tabs.map((t, i) => (
        <Link key={t.key} href={i === 0 ? base : `${base}?tab=${t.key}`} scroll={false} aria-current={active === t.key ? "page" : undefined}
          className={cn("-mb-px border-b-2 px-3 py-2.5 text-[0.95rem] font-medium whitespace-nowrap", active === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
          {t.label}{t.count ? <span className="ml-1.5 text-xs text-muted-foreground">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
