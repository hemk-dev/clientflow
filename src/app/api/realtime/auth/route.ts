import { NextResponse } from "next/server";
import { buildContext, loadUser } from "@/server/context";
import { prisma } from "@/server/db";
import { AppError, forbiddenError } from "@/server/errors";
import { channels, pusherServer } from "@/server/realtime";
import { api } from "@/server/route";
import { projectScope } from "@/server/services/access";

/** Pusher asks here before letting a browser listen to a private channel. */
export const POST = api(async (req: Request) => {
  const user = await loadUser();
  const pusher = pusherServer();
  if (!pusher) throw new AppError("NOT_CONFIGURED", "Realtime is not configured.");
  const form = await req.formData(), socket = String(form.get("socket_id") ?? ""), channel = String(form.get("channel_name") ?? "");
  if (!/^\d+\.\d+$/.test(socket)) throw new AppError("INVALID", "Bad socket id.");
  let allowed = channel === channels.user(user.id);
  const m = /^private-project-(staff|client)-([a-z0-9]+)$/.exec(channel);
  if (!allowed && m) {
    const project = await prisma.project.findUnique({ where: { id: m[2] }, include: { organization: true } });
    const member = project && await prisma.organizationMember.findUnique({ where: { organizationId_userId: { organizationId: project.organizationId, userId: user.id } } });
    if (project && member && project.organization.status === "ACTIVE" && (member.role === "CLIENT") === (m[1] === "client")) {
      const ctx = buildContext(user, project.organization, member);
      allowed = !!(await ctx.db.project.findFirst({ where: { AND: [{ id: project.id }, projectScope(ctx)] }, select: { id: true } }));
    }
  }
  if (!allowed) throw forbiddenError();
  return NextResponse.json(pusher.authorizeChannel(socket, channel));
});
