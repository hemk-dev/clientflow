"use server";
import { signOut } from "@/server/auth";
export async function logoutAction(): Promise<{ ok: true; data: null }> { await signOut({ redirectTo: "/login" }); return { ok: true, data: null }; }
