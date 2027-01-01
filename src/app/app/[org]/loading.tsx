import { Skeleton } from "@/components/ui/skeleton";
export default function Loading() {
  return (
    <div role="status" aria-label="Loading">
      <Skeleton className="h-9 w-56" /><Skeleton className="mt-3 h-5 w-80 max-w-full" />
      <Skeleton className="mt-8 h-24 w-full" />
      <div className="mt-6 grid gap-6 lg:grid-cols-3"><Skeleton className="h-80 lg:col-span-2" /><Skeleton className="h-80" /></div>
    </div>
  );
}
