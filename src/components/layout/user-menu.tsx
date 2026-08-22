"use client";

import { useTransition } from "react";
import { LogOut, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/server/actions/auth";
import { initials } from "@/lib/utils";

export function UserMenu({ name, email }: { name: string | null; email: string | null }) {
  const label = name || email || "Account";
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Account menu">
          <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
            {initials(label) || <User className="size-3.5" />}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        {email ? (
          <div className="px-2 pb-1.5 text-xs text-muted-foreground">{email}</div>
        ) : null}
        <DropdownMenuSeparator />
        {/*
          The action runs from onSelect rather than a nested <form>: a submit
          button inside a Radix menu item never fires, because the item
          intercepts the click and closes the menu — unmounting the form first.
          preventDefault keeps the menu open until the redirect lands.
        */}
        <DropdownMenuItem
          className="text-destructive"
          disabled={pending}
          data-testid="sign-out"
          onSelect={(event) => {
            event.preventDefault();
            startTransition(async () => {
              await signOut();
            });
          }}
        >
          <LogOut />
          {pending ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
