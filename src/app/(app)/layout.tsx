import Link from "next/link";
import { Plus } from "lucide-react";
import { requireSession } from "@/lib/supabase/session";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { SearchCommand } from "@/components/layout/search-command";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[236px_1fr]">
      <aside className="hidden border-r border-border bg-card/50 lg:flex lg:flex-col lg:gap-6 lg:p-4">
        <Link href="/dashboard" className="flex items-center gap-2 px-2 py-1">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
            LC
          </span>
          <span className="font-semibold tracking-tight">Lead CRM</span>
        </Link>
        <SidebarNav />
        <div className="mt-auto px-2">
          <Button asChild size="sm" className="w-full">
            <Link href="/leads?new=1">
              <Plus /> New lead
            </Link>
          </Button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-border bg-background/85 px-4 py-3 backdrop-blur lg:px-8">
          <Link href="/dashboard" className="font-semibold tracking-tight lg:hidden">
            Lead CRM
          </Link>
          <div className="flex-1">
            <SearchCommand />
          </div>
          <UserMenu name={session.fullName} email={session.email} />
        </header>

        <div className="border-b border-border px-4 py-2 lg:hidden">
          <SidebarNav />
        </div>

        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
