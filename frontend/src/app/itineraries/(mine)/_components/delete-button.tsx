"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, useConfirm, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";

export function DeleteButton({
  path,
  label = "Delete",
  description,
  returnTo,
}: {
  path: string;
  label?: string;
  description: string;
  returnTo?: string;
}) {
  const { confirm, dialog } = useConfirm();
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();
  const toast = useToast();
  return (
    <div className="space-y-2">
      {dialog}
      {error && <Alert tone="error">{error}</Alert>}
      <Button
        variant="danger"
        size="sm"
        loading={busy || pending}
        onClick={async () => {
          // GEN-03: all deletes and unlinks require explicit confirmation.
          if (
            !(await confirm({
              title: `${label}?`,
              description,
              tone: "danger",
              confirmLabel: label,
            }))
          )
            return;
          setBusy(true);
          setError("");
          try {
            await apiFetch(path, { method: "DELETE" });
            toast.success("Removed successfully.");
            startTransition(() => {
              if (returnTo) router.replace(returnTo);
              router.refresh();
            });
          } catch (e) {
            setError(
              e instanceof ApiError
                ? e.message
                : "Could not remove this item. Please try again.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {label}
      </Button>
    </div>
  );
}
