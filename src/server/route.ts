import "server-only";
import { NextResponse } from "next/server";
import { AppError } from "./errors";
import { log } from "./logger";

/** Wraps a route handler so failures become JSON with the right status, and unexpected ones are logged. */
export function api<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try { return await handler(...args); } catch (error) {
      if (error instanceof AppError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
      log.error("route failed", { error });
      return NextResponse.json({ error: "Something went wrong.", code: "INTERNAL" }, { status: 500 });
    }
  };
}

/** RFC 5987, so any file name survives and none can break out of the header. */
export function contentDisposition(kind: "inline" | "attachment", name: string) {
  const ascii = name.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}
