export type ErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "INVALID" | "CONFLICT" | "LIMIT" | "RATE_LIMITED" | "SUSPENDED" | "NOT_CONFIGURED";

const HTTP: Record<ErrorCode, number> = { UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, INVALID: 400, CONFLICT: 409, LIMIT: 402, RATE_LIMITED: 429, SUSPENDED: 403, NOT_CONFIGURED: 503 };

/** An expected failure whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(public code: ErrorCode, message: string, public fieldErrors?: Record<string, string>) { super(message); this.name = "AppError"; }
  get status() { return HTTP[this.code]; }
}
export const notFoundError = (what = "That item") => new AppError("NOT_FOUND", `${what} could not be found.`);
export const forbiddenError = () => new AppError("FORBIDDEN", "You do not have permission to do that.");
