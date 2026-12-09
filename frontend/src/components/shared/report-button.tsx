"use client";

/**
 * <ReportButton targetType targetId /> (team contract, GEN-09).
 * Owner: Youssef Khafagy. Report a post, comment, review or itinerary with a
 * reason, at most once per item (the backend enforces it). Guests are sent to
 * log in; admins and moderators do not see it.
 */
import { useState } from "react";
import { Button, ConfirmDialog, TextAreaField, useToast } from "@/components/ui";
import { apiFetch, goToLogin } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
import { UserRole } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/auth-context";

export interface ReportButtonProps {
  targetType: "post" | "comment" | "review" | "itinerary";
  targetId: string;
}

const NOUN: Record<ReportButtonProps["targetType"], string> = {
  post: "post",
  comment: "comment",
  review: "review",
  itinerary: "itinerary",
};

export function ReportButton({ targetType, targetId }: ReportButtonProps) {
  const { user, status } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [reported, setReported] = useState(false);

  if (status === "authenticated" && user?.role !== UserRole.USER) return null;

  const openDialog = () => {
    if (status !== "authenticated") {
      goToLogin("required");
      return;
    }
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setReason("");
    setError(undefined);
  };

  const send = async () => {
    if (!reason.trim()) {
      setError("Please tell us what is wrong");
      return;
    }
    setBusy(true);
    try {
      await apiFetch("/reports", { method: "POST", body: { targetType, targetId, reason: reason.trim() } });
      setReported(true);
      close();
      toast.success("Thank you. An admin will review your report.");
    } catch (e) {
      if (e instanceof ApiError && e.code === "ALREADY_REPORTED") {
        setReported(true);
        close();
        toast.info("You have already reported this.");
      } else if (e instanceof ApiError && e.fieldErrors.reason) {
        setError(e.fieldErrors.reason);
      } else {
        toast.error(e instanceof ApiError ? e.message : "Could not send the report");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="ghost" size="sm" onClick={openDialog} disabled={reported || status === "loading"}>
        {reported ? "Reported" : "Report"}
      </Button>
      <ConfirmDialog
        open={open}
        title={`Report this ${NOUN[targetType]}`}
        description="Tell the admins what is wrong. You can report each item once."
        confirmLabel="Send report"
        loading={busy}
        onConfirm={send}
        onCancel={close}
      >
        <TextAreaField
          label="Reason"
          required
          rows={3}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setError(undefined);
          }}
          error={error}
          placeholder="For example: offensive language, spam, false information"
        />
      </ConfirmDialog>
    </>
  );
}
