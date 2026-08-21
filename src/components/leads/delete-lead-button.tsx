"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteLead } from "@/server/actions/leads";

export function DeleteLeadButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() => {
        if (!confirm(`Delete ${name}? Their notes, emails and files go too.`)) return;
        startTransition(async () => {
          const result = await deleteLead(id);
          if (result.ok) {
            toast.success("Lead deleted");
            router.push("/leads");
          } else {
            toast.error(result.error);
          }
        });
      }}
    >
      <Trash2 className="text-destructive" /> Delete
    </Button>
  );
}
