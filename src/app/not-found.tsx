import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">We could not find that page</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        The lead may have been deleted, or the link may be wrong.
      </p>
      <div className="flex gap-2">
        <Button asChild>
          <Link href="/leads">Back to leads</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard">Dashboard</Link>
        </Button>
      </div>
    </main>
  );
}
