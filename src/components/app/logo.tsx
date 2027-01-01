import { cn } from "@/lib/utils";
/** Two streams joining: the agency's side and the client's side. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden fill="none" strokeWidth="4.5" strokeLinecap="round">
      <path d="M4 9c9 0 9 7 15 7h9" stroke="currentColor" /><path d="M4 23c5.500 0 7.500-2.600 9.600-4.700" stroke="var(--marigold)" />
    </svg>
  );
}
export function Logo({ className }: { className?: string }) {
  return <span className={cn("inline-flex items-center gap-2 font-display text-lg font-semibold tracking-tight", className)}><Mark />ClientFlow</span>;
}
