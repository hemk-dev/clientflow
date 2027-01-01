import { isPreviewable } from "@/lib/files";
import { loadOrgContext } from "@/server/context";
import { api, contentDisposition } from "@/server/route";
import { findFile } from "@/server/services/files";
import { storage } from "@/server/storage";

export const GET = api(async (req: Request, { params }: RouteContext<"/api/orgs/[org]/files/[id]">) => {
  const { org, id } = await params;
  const file = await findFile(await loadOrgContext(org), id);
  const inline = new URL(req.url).searchParams.has("preview") && isPreviewable(file.contentType);
  const disposition = contentDisposition(inline ? "inline" : "attachment", file.name);
  const url = await storage().downloadUrl(file.storageKey, { type: file.contentType, disposition });
  if (url) return new Response(null, { status: 302, headers: { location: url, "cache-control": "private, no-store" } });
  return new Response(Buffer.from(await storage().read(file.storageKey)), {
    headers: { "content-type": file.contentType, "content-disposition": disposition, "cache-control": "private, no-store", "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; object-src 'self'; frame-ancestors 'self'" },
  });
});
