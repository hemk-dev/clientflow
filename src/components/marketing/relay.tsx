import { Check, FileText, MessageSquare, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
const pill = "rounded-full px-2.5 py-0.5 text-xs font-semibold";
const STEPS = [
  { side: "team", title: "Your designer submits the homepage", body: "The client gets an email and an item at the top of their portal.", art: <p className="flex items-center gap-3"><Upload className="size-5 text-primary" /><span className="font-medium">homepage-v1.pdf</span><span className={cn(pill, "ml-auto bg-warn-bg text-warn")}>In review</span></p> },
  { side: "client", title: "The client asks for a change", body: "The note stays on the deliverable, next to the file it is about.", art: <p className="flex gap-3"><MessageSquare className="mt-0.5 size-5 shrink-0 text-chart-3" /><span>“Could the header be darker, so the bread stands out?”</span></p> },
  { side: "team", title: "Version two goes up", body: "Both versions stay in the history, so nobody has to ask which one is current.", art: <p className="flex items-center gap-3"><Upload className="size-5 text-primary" /><span className="font-medium">homepage-v2.pdf</span><span className={cn(pill, "ml-auto bg-warn-bg text-warn")}>In review</span></p> },
  { side: "client", title: "Approved, with a name and a date", body: "The approval is on record, and the project moves forward for everyone.", art: <p className="flex items-center gap-3"><span className="grid size-6 place-items-center rounded-full bg-chart-1 text-white"><Check className="size-4" /></span><span className="font-medium">Homepage design</span><span className={cn(pill, "ml-auto bg-good-bg text-good")}>Approved</span></p> },
  { side: "team", title: "The invoice goes out", body: "Totals, tax and discount are worked out for you. Reminders send themselves.", art: <p className="flex items-center gap-3"><FileText className="size-5 text-primary" /><span className="font-medium">INV-0042</span><span className="ml-auto font-display text-lg font-semibold tabular-nums">$4,200</span></p> },
  { side: "client", title: "Paid from the same page", body: "By card through your own Stripe account, or by transfer that you record yourself.", art: <p className="flex items-center gap-3"><FileText className="size-5 text-primary" /><span className="font-medium">INV-0042</span><span className={cn(pill, "ml-auto bg-good-bg text-good")}>Paid</span></p> },
] as const;
/** The baton passes between two lanes, like the two strokes of the logo. */
export function Relay() {
  return (
    <div className="relative mt-14">
      <div aria-hidden className="mb-8 hidden grid-cols-2 gap-28 font-display text-lg font-semibold md:grid"><p className="text-right">Your team</p><p>Your client</p></div>
      <div aria-hidden className="absolute top-2 bottom-4 left-[11px] w-0.5 bg-input md:top-14 md:left-1/2 md:-ml-px"><div className="relay-line size-full origin-top bg-primary" /></div>
      <ol className="space-y-9 md:-space-y-8">{STEPS.map((s) => { const team = s.side === "team"; return (
        <li key={s.title} className={cn("relay-step relative pl-11 md:w-[calc(50%-3.5rem)] md:pl-0", team ? "md:mr-auto" : "md:ml-auto")}>
          <span aria-hidden className={cn("absolute top-6 left-0 size-6 rounded-full border-4 border-background md:left-auto", team ? "bg-primary md:-right-[4.250rem]" : "bg-marigold md:-left-[4.250rem]")} />
          <p className="mb-1 text-sm font-semibold text-muted-foreground md:sr-only">{team ? "Your team" : "Your client"}</p>
          <div className={cn("rounded-xl border bg-card p-5", team ? "" : "border-l-4 border-l-marigold")}>{s.art}</div>
          <h3 className="mt-4 text-xl font-semibold">{s.title}</h3><p className="mt-1 text-muted-foreground">{s.body}</p>
        </li>); })}</ol>
    </div>
  );
}
