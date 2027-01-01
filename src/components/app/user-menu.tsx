"use client";
import { LogOut, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { logout } from "@/server/actions/auth";
import { Face, displayName } from "./bits";

export function UserMenu({ user }: { user: { name: string | null; email: string; image: string | null; isSuperAdmin: boolean } }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Your account" className="grid size-10 place-items-center rounded-full"><Face person={user} size={32} /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <div className="px-2 py-2"><p className="truncate font-semibold">{displayName(user)}</p><p className="truncate text-sm text-muted-foreground">{user.email}</p></div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link href="/account"><UserRound />Account settings</Link></DropdownMenuItem>
        {user.isSuperAdmin && <DropdownMenuItem asChild><Link href="/admin"><ShieldCheck />Platform admin</Link></DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void logout()}><LogOut />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
