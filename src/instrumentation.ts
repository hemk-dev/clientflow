import type { Instrumentation } from "next";

/** Every uncaught server error ends up here. Add Sentry or similar in this one place. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { log } = await import("./server/logger");
  log.error("request failed", { error, path: request.path.split("?")[0], method: request.method, route: context.routePath, kind: context.routeType });
};
