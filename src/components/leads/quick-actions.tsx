"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { addActivity } from "@/server/actions/activities";
import { createTask } from "@/server/actions/tasks";
import { todayISO } from "@/lib/utils";

export function QuickActions({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [tab, setTab] = useState("note");
  const noteForm = useRef<HTMLFormElement>(null);
  const taskForm = useRef<HTMLFormElement>(null);

  const [activityState, activityAction, activityPending] = useActionState(addActivity, null);
  const [taskState, taskAction, taskPending] = useActionState(createTask, null);

  useEffect(() => {
    if (activityState?.ok) {
      toast.success("Logged");
      noteForm.current?.reset();
      router.refresh();
    } else if (activityState && !activityState.ok) {
      toast.error(activityState.error);
    }
  }, [activityState, router]);

  useEffect(() => {
    if (taskState?.ok) {
      toast.success("Follow-up scheduled");
      taskForm.current?.reset();
      router.refresh();
    } else if (taskState && !taskState.ok) {
      toast.error(taskState.error);
    }
  }, [taskState, router]);

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList className="grid w-full grid-cols-4">
        <TabsTrigger value="note">Note</TabsTrigger>
        <TabsTrigger value="call">Call</TabsTrigger>
        <TabsTrigger value="meeting">Meeting</TabsTrigger>
        <TabsTrigger value="task">Follow-up</TabsTrigger>
      </TabsList>

      {(["note", "call", "meeting"] as const).map((type) => (
        <TabsContent key={type} value={type}>
          <form ref={tab === type ? noteForm : undefined} action={activityAction} className="space-y-2">
            <input type="hidden" name="lead_id" value={leadId} />
            <input type="hidden" name="type" value={type} />
            <Textarea
              name="content"
              required
              rows={3}
              placeholder={
                type === "note"
                  ? "What did you learn about this lead?"
                  : type === "call"
                    ? "How did the call go?"
                    : "What came out of the meeting?"
              }
              data-testid={`${type}-input`}
            />
            <Button type="submit" size="sm" disabled={activityPending} data-testid={`${type}-submit`}>
              {activityPending ? "Saving…" : `Log ${type}`}
            </Button>
          </form>
        </TabsContent>
      ))}

      <TabsContent value="task">
        <form ref={taskForm} action={taskAction} className="space-y-3">
          <input type="hidden" name="lead_id" value={leadId} />
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Task</Label>
            <Input id="task-title" name="title" required placeholder="Send the proposal" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="task-due">Due date</Label>
            <Input id="task-due" name="due_date" type="date" defaultValue={todayISO()} />
          </div>
          <Button type="submit" size="sm" disabled={taskPending}>
            {taskPending ? "Scheduling…" : "Schedule follow-up"}
          </Button>
        </form>
      </TabsContent>
    </Tabs>
  );
}
