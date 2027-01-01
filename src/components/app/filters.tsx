"use client";
import { LoaderCircle, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";

type Filter = { name: string; label: string; options: { value: string; label: string }[] };

/** Filters live in the URL: they survive a reload, and a filtered list can be shared as a link. */
export function Filters({ search, filters = [] }: { search?: string; filters?: Filter[] }) {
  const router = useRouter(), path = usePathname(), sp = useSearchParams();
  const [pending, start] = useTransition();
  const box = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const set = (name: string, value: string) => {
    const q = new URLSearchParams(window.location.search);
    if (value) q.set(name, value); else q.delete(name);
    q.delete("page");
    start(() => router.replace(`${path}${q.size ? `?${q}` : ""}`, { scroll: false }));
  };
  const active = [search ? "q" : "", ...filters.map((f) => f.name)].some((n) => n && sp.get(n));
  return (
    <div role="search" className="mb-4 flex flex-wrap items-center gap-2">
      {search && (
        <div className="relative w-full sm:w-64">
          {pending ? <LoaderCircle className="absolute top-3 left-3 size-4 animate-spin text-muted-foreground" /> : <Search className="absolute top-3 left-3 size-4 text-muted-foreground" />}
          <input ref={box} type="search" aria-label={search} placeholder={search} defaultValue={sp.get("q") ?? ""} className="field pl-9"
            onChange={(e) => { const v = e.target.value; clearTimeout(timer.current); timer.current = setTimeout(() => set("q", v.trim()), 300); }} />
        </div>
      )}
      {filters.map((f) => (
        <select key={f.name} aria-label={f.label} value={sp.get(f.name) ?? ""} onChange={(e) => set(f.name, e.target.value)} className="field w-auto max-w-[48%] sm:max-w-52">
          <option value="">{f.label}</option>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ))}
      {active && <button type="button" onClick={() => { if (box.current) box.current.value = ""; const view = sp.get("view"); start(() => router.replace(view ? `${path}?view=${encodeURIComponent(view)}` : path, { scroll: false })); }} className="h-10 px-2 text-sm font-semibold text-primary hover:underline">Clear</button>}
    </div>
  );
}
