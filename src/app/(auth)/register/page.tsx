import { redirect } from "next/navigation";
import { GoogleButton, RegisterForm } from "@/components/forms/auth-forms";
import { getSessionUser } from "@/server/context";
import { features } from "@/server/env";
export const metadata = { title: "Create your account", robots: { index: true } };
export default async function Register({ searchParams }: PageProps<"/register">) {
  const sp = await searchParams, next = typeof sp.next === "string" ? sp.next : undefined;
  if (await getSessionUser()) redirect("/app");
  return <><h1 className="text-3xl font-semibold">Create your account</h1><p className="mt-2 mb-7 text-muted-foreground">No card needed.</p>{features.google() && <GoogleButton next={next} />}<RegisterForm next={next} /></>;
}
