"use client";
import { useRouter } from "next/navigation";
export function YearPicker({ years, year }: { years: number[]; year: number }) {
  const router = useRouter(), all = years.includes(year) ? years : [year, ...years];
  return <select aria-label="Year" className="field w-auto" value={year} onChange={(e) => router.push(`?year=${e.target.value}`, { scroll: false })}>{all.map((y) => <option key={y}>{y}</option>)}</select>;
}
