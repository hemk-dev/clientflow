import "server-only";
import { notFound } from "next/navigation";
import { AppError } from "./errors";
/** Shows the not-found page for missing or out-of-reach records, and lets other errors through. */
export async function orNotFound<T>(p: Promise<T>): Promise<T> {
  try { return await p; } catch (e) { if (e instanceof AppError && e.code === "NOT_FOUND") notFound(); throw e; }
}
