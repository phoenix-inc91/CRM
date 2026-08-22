"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Paperclip, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Attachment } from "@/lib/types";
import { Time } from "@/components/ui/time";
import { deleteAttachment, getAttachmentUrl, uploadAttachment } from "@/server/actions/attachments";

export function AttachmentsPanel({
  leadId,
  attachments,
}: {
  leadId: string;
  attachments: Attachment[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [state, action, uploading] = useActionState(uploadAttachment, null);

  useEffect(() => {
    if (state?.ok) {
      toast.success("File uploaded");
      formRef.current?.reset();
      router.refresh();
    } else if (state && !state.ok) {
      toast.error(state.error);
    }
  }, [state, router]);

  function open(path: string) {
    startTransition(async () => {
      const result = await getAttachmentUrl(path);
      if (result.ok) window.open(result.data, "_blank", "noopener");
      else toast.error(result.error);
    });
  }

  return (
    <div className="space-y-3">
      <form ref={formRef} action={action} className="flex items-center gap-2">
        <input type="hidden" name="lead_id" value={leadId} />
        <Input type="file" name="file" required className="cursor-pointer" />
        <Button type="submit" size="sm" variant="outline" disabled={uploading}>
          <Paperclip /> {uploading ? "Uploading…" : "Upload"}
        </Button>
      </form>

      {attachments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No files yet. Max 10MB per file.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {attachments.map((file) => (
            <li key={file.id} className="flex items-center gap-3 px-3 py-2">
              <Paperclip className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{file.file_name}</p>
                <p className="text-xs text-muted-foreground">
                  <Time value={file.created_at} />
                  {file.size_bytes ? ` · ${Math.max(1, Math.round(file.size_bytes / 1024))} KB` : ""}
                </p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                disabled={pending}
                onClick={() => open(file.storage_path)}
                aria-label={`Download ${file.file_name}`}
              >
                <Download />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                disabled={pending}
                aria-label={`Delete ${file.file_name}`}
                onClick={() => {
                  if (!confirm(`Delete ${file.file_name}?`)) return;
                  startTransition(async () => {
                    const result = await deleteAttachment(file.id, file.storage_path, leadId);
                    if (result.ok) {
                      toast.success("Deleted");
                      router.refresh();
                    } else {
                      toast.error(result.error);
                    }
                  });
                }}
              >
                <Trash2 className="text-destructive" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
