import { loadOrgContext } from "@/server/context";
import { renderInvoicePdf } from "@/server/pdf/invoice";
import { api, contentDisposition } from "@/server/route";
import { getInvoice } from "@/server/services/invoices";

export const GET = api(async (_req: Request, { params }: RouteContext<"/api/orgs/[org]/invoices/[id]/pdf">) => {
  const { org, id } = await params;
  const ctx = await loadOrgContext(org);
  const invoice = await getInvoice(ctx, id);
  const pdf = await renderInvoicePdf(ctx.org, invoice);
  return new Response(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": contentDisposition("attachment", `${invoice.number}.pdf`), "cache-control": "private, no-store" } });
});
