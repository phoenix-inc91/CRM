import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { signupsEnabled } from "@/lib/auth-config";

export const metadata = { title: "Sign in · Lead CRM" };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <div className="flex items-center justify-center px-6 py-16">
        <Suspense fallback={null}>
          <LoginForm allowSignup={signupsEnabled()} />
        </Suspense>
      </div>

      <aside className="hidden flex-col justify-between bg-primary/5 p-12 lg:flex">
        <div className="text-sm font-semibold tracking-tight">Lead CRM</div>
        <div className="space-y-6">
          <h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight">
            Every lead, every follow-up, one place.
          </h2>
          <ul className="space-y-3 text-sm text-muted-foreground">
            <li>Bulk-import messy lead lists and dedupe them on the way in.</li>
            <li>Track the pipeline on a board, not in a spreadsheet.</li>
            <li>Send email from the lead page and keep the whole thread on file.</li>
            <li>Never let a follow-up go quietly cold.</li>
          </ul>
        </div>
        <p className="text-xs text-muted-foreground">Built on Next.js, Supabase and Resend.</p>
      </aside>
    </main>
  );
}
