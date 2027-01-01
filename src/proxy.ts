import { NextResponse, type NextRequest } from "next/server";

/**
 * A quick redirect for visitors with no session cookie. It is a convenience, not
 * the lock: every page, action and route checks the session in the database.
 */
export function proxy(req: NextRequest) {
  const signedIn = req.cookies.getAll().some((c) => /^(__Secure-)?authjs\.session-token(\.\d+)?$/.test(c.name));
  if (signedIn) return NextResponse.next();
  const url = new URL("/login", req.url);
  url.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(url);
}
export const config = { matcher: ["/app/:path*", "/portal/:path*", "/admin/:path*", "/account/:path*"] };
