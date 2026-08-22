"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { sendMagicLink, signInWithPassword, signUpWithPassword } from "@/server/actions/auth";

export function LoginForm({ allowSignup = false }: { allowSignup?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/dashboard";
  const [mode, setMode] = useState("password");

  const [signInState, signInAction, signingIn] = useActionState(signInWithPassword, null);
  const [signUpState, signUpAction, signingUp] = useActionState(signUpWithPassword, null);
  const [linkState, linkAction, sendingLink] = useActionState(sendMagicLink, null);

  useEffect(() => {
    const error = params.get("error");
    if (error) toast.error(error);
  }, [params]);

  useEffect(() => {
    if (signInState?.ok) {
      router.push(signInState.data.redirectTo || next);
      router.refresh();
    } else if (signInState && !signInState.ok) {
      toast.error(signInState.error);
    }
  }, [signInState, router, next]);

  useEffect(() => {
    if (signUpState?.ok) {
      if (signUpState.data.needsConfirmation) {
        toast.success("Check your inbox to confirm your address");
      } else {
        router.push("/dashboard");
        router.refresh();
      }
    } else if (signUpState && !signUpState.ok) {
      toast.error(signUpState.error);
    }
  }, [signUpState, router]);

  useEffect(() => {
    if (linkState?.ok) toast.success("Magic link sent — check your inbox");
    else if (linkState && !linkState.ok) toast.error(linkState.error);
  }, [linkState]);

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-sm text-muted-foreground">Use your email and password, or a magic link.</p>
      </div>

      <Tabs value={mode} onValueChange={setMode}>
        <TabsList className={allowSignup ? "grid w-full grid-cols-3" : "grid w-full grid-cols-2"}>
          <TabsTrigger value="password">Sign in</TabsTrigger>
          {allowSignup ? <TabsTrigger value="signup">Sign up</TabsTrigger> : null}
          <TabsTrigger value="magic">Magic link</TabsTrigger>
        </TabsList>

        <TabsContent value="password">
          <form action={signInAction} className="space-y-4" data-testid="signin-form">
            <input type="hidden" name="next" value={next} />
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" required autoComplete="current-password" />
            </div>
            <Button type="submit" className="w-full" disabled={signingIn}>
              {signingIn ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </TabsContent>

        {allowSignup ? (
        <TabsContent value="signup">
          <form action={signUpAction} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="full_name">Your name</Label>
              <Input id="full_name" name="full_name" placeholder="Ada Lovelace" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="signup-email">Email</Label>
              <Input id="signup-email" name="email" type="email" required autoComplete="email" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="signup-password">Password</Label>
              <Input id="signup-password" name="password" type="password" required minLength={6} autoComplete="new-password" />
            </div>
            <Button type="submit" className="w-full" disabled={signingUp}>
              {signingUp ? "Creating…" : "Create account"}
            </Button>
          </form>
        </TabsContent>
        ) : null}

        <TabsContent value="magic">
          <form action={linkAction} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="magic-email">Email</Label>
              <Input id="magic-email" name="email" type="email" required autoComplete="email" />
            </div>
            <Button type="submit" variant="outline" className="w-full" disabled={sendingLink}>
              {sendingLink ? "Sending…" : "Email me a link"}
            </Button>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  );
}
