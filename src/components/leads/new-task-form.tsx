"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createTask } from "@/server/actions/tasks";
import { todayISO } from "@/lib/utils";

export function NewTaskForm({ leadId }: { leadId?: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(createTask, null);

  useEffect(() => {
    if (state?.ok) {
      toast.success("Follow-up added");
      formRef.current?.reset();
      router.refresh();
    } else if (state && !state.ok) {
      toast.error(state.error);
    }
  }, [state, router]);

  return (
    <form ref={formRef} action={action} className="flex flex-wrap items-center gap-2">
      {leadId ? <input type="hidden" name="lead_id" value={leadId} /> : null}
      <Input
        name="title"
        required
        placeholder="Call back about pricing"
        className="min-w-56 flex-1"
        data-testid="task-title-input"
      />
      <Input name="due_date" type="date" defaultValue={todayISO()} className="w-40" />
      <Button type="submit" disabled={pending}>
        <Plus /> {pending ? "Adding…" : "Add"}
      </Button>
    </form>
  );
}
