import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { log } from "@/server/logger";

export const dynamic = "force-dynamic";
export async function GET() {
  try { await prisma.$queryRaw`SELECT 1`; return NextResponse.json({ status: "ok" }); } catch (error) {
    log.error("health check failed", { error });
    return NextResponse.json({ status: "database unavailable" }, { status: 503 });
  }
}
