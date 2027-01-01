import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import type { Permission } from "@/lib/permissions";
import { AppError, forbiddenError } from "./errors";
import { loadOrgContext, loadUser, type OrgContext, type SessionUser } from "./context";
import { log } from "./logger";

export function toFailure(error: unknown, where: string): Extract<ActionResult, { ok: false }> {
  unstable_rethrow(error);
  if (error instanceof AppError) return { ok: false, error: error.message, code: error.code, fieldErrors: error.fieldErrors };
  log.error("action failed", { where, error });
  return { ok: false, error: "Something went wrong on our side. Please try again.", code: "INTERNAL" };
}

export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (r.success) return r.data;
  const fieldErrors: Record<string, string> = {};
  for (const i of r.error.issues) fieldErrors[i.path.join(".")] ??= i.message;
  throw new AppError("INVALID", r.error.issues[0]?.message ?? "Check the form and try again.", fieldErrors);
}

/** Anyone: sign-up, sign-in, password recovery. */
export function publicAction<S extends z.ZodType, T>(schema: S, run: (input: z.output<S>) => Promise<T>) {
  return async (input: z.input<S>): Promise<ActionResult<T>> => {
    try { return { ok: true, data: await run(parse(schema, input)) }; } catch (e) { return toFailure(e, run.name || "public"); }
  };
}

export function userAction<S extends z.ZodType, T>(schema: S, run: (user: SessionUser, input: z.output<S>) => Promise<T>) {
  return async (input: z.input<S>): Promise<ActionResult<T>> => {
    try {
      const user = await loadUser();
      const data = await run(user, parse(schema, input));
      revalidatePath("/", "layout");
      return { ok: true, data };
    } catch (e) { return toFailure(e, "user"); }
  };
}

export function adminAction<S extends z.ZodType, T>(schema: S, run: (user: SessionUser, input: z.output<S>) => Promise<T>) {
  return userAction(schema, async (user, input) => {
    if (!user.isSuperAdmin) throw forbiddenError();
    return run(user, input);
  });
}

/**
 * The one way a workspace or portal mutation runs: sign-in, membership,
 * organization status, permission and input are all checked before `run`.
 * `"staff"` admits any team member, `"any"` also admits portal users; the
 * service must then decide what the caller may touch.
 */
export function orgAction<S extends z.ZodType, T>(access: Permission | "staff" | "any", schema: S, run: (ctx: OrgContext, input: z.output<S>) => Promise<T>) {
  return async (orgSlug: string, input: z.input<S>): Promise<ActionResult<T>> => {
    try {
      const ctx = await loadOrgContext(String(orgSlug));
      if (access === "staff" ? ctx.isClient : access !== "any" && !ctx.can(access)) throw forbiddenError();
      const data = await run(ctx, parse(schema, input));
      revalidatePath("/", "layout");
      return { ok: true, data };
    } catch (e) { return toFailure(e, `org:${access}`); }
  };
}
