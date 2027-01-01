import { NextResponse } from "next/server";
import { AppError } from "@/server/errors";
import { log } from "@/server/logger";
import { api } from "@/server/route";
import { handleEvent, verifyEvent } from "@/server/services/stripe-billing";

export const maxDuration = 30;
export const POST = api(async (req: Request) => {
  const signature = req.headers.get("stripe-signature");
  if (!signature) throw new AppError("INVALID", "Missing signature.");
  const event = verifyEvent(await req.text(), signature);
  const result = await handleEvent(event);
  log.info("stripe event", { id: event.id, type: event.type, result });
  return NextResponse.json({ received: true });
});
