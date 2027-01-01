import { NextResponse } from "next/server";
import { loadUser } from "@/server/context";
import { api } from "@/server/route";
import { inbox } from "@/server/services/notifications";

export const GET = api(async () => NextResponse.json(await inbox((await loadUser()).id), { headers: { "cache-control": "no-store" } }));
