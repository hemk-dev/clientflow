import "server-only";
import { after } from "next/server";
import { log } from "./logger";

/** Runs side effects once the response is sent. Outside a request (jobs, tests, scripts) it runs them now. */
export async function defer(name: string, fn: () => Promise<unknown>) {
  const safe = async () => { try { await fn(); } catch (error) { log.error("deferred work failed", { name, error }); } };
  try { after(safe); } catch { await safe(); }
}
