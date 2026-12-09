
"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useConfirm, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";
import { UserRole, UserStatus, type User } from "@/lib/api/types";

type AccountActionsProps = Pick<User, "id" | "name" | "role" | "status">;

export function AccountActions({ account }: { account: AccountActionsProps }) {
  const router = useRouter();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const [loading, setLoading] = useState(false);
  const [showResetForm, setShowResetForm] = useState(false);
  const [temporaryPassword, setTemporaryPassword] = useState("");

  const isAdmin = account.role === UserRole.ADMIN;

  const isModerator =
    account.role === UserRole.AIRLINE_MODERATOR ||
    account.role === UserRole.HOTEL_MODERATOR;

  const canChangeStatus =
    account.status === UserStatus.ACTIVE ||
    account.status === UserStatus.SUSPENDED;

  const isSuspended = account.status === UserStatus.SUSPENDED;
  const action = isSuspended ? "reactivate" : "suspend";
  const endpointType = isModerator ? "moderators" : "users";

  async function handleAction() {
    const approved = await confirm({
      title: isSuspended ? "Reactivate account?" : "Suspend account?",
      description: isSuspended
        ? `Reactivate ${account.name}'s account? They will be able to use the platform again.`
        : `Suspend ${account.name}'s account? They may lose access to the platform.`,
      confirmLabel: isSuspended ? "Reactivate" : "Suspend",
      tone: isSuspended ? "primary" : "danger",
    });

    if (!approved) return;

    setLoading(true);

    try {
      await apiFetch(
        `/admin/${endpointType}/${encodeURIComponent(account.id)}/${action}`,
        { method: "PATCH" },
      );

      toast.success(
        isSuspended
          ? `${account.name}'s account was reactivated.`
          : `${account.name}'s account was suspended.`,
      );

      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!temporaryPassword.trim()) {
      toast.error("Please enter a temporary password.");
      return;
    }

    const approved = await confirm({
      title: "Reset password?",
      description: `Reset ${account.name}'s password? They will need to choose a new password at their next login.`,
      confirmLabel: "Reset password",
      tone: "danger",
    });

    if (!approved) return;

    setLoading(true);

    try {
      await apiFetch(
        `/admin/users/${encodeURIComponent(account.id)}/reset-password`,
        {
          method: "POST",
          body: { temporaryPassword },
        },
      );

      toast.success(
        `${account.name}'s password was reset successfully.`,
      );

      setTemporaryPassword("");
      setShowResetForm(false);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  if (isAdmin) {
    return <span className="text-ink-500">—</span>;
  }

  return (
    <>
      <div className="flex flex-col items-start gap-2">
        {canChangeStatus && (
          <button
            type="button"
            onClick={handleAction}
            disabled={loading}
            className={
              isSuspended
                ? "text-sm font-medium text-success-700 hover:underline disabled:opacity-50"
                : "text-sm font-medium text-danger-700 hover:underline disabled:opacity-50"
            }
          >
            {loading
              ? "Please wait..."
              : isSuspended
                ? "Reactivate"
                : "Suspend"}
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowResetForm(!showResetForm)}
          disabled={loading}
          className="text-sm font-medium text-brand-700 hover:underline disabled:opacity-50"
        >
          Reset password
        </button>

        {showResetForm && (
          <form
            onSubmit={handleResetPassword}
            className="mt-1 flex w-56 flex-col gap-2"
          >
            <input
              type="password"
              value={temporaryPassword}
              onChange={(event) => setTemporaryPassword(event.target.value)}
              placeholder="Temporary password"
              autoComplete="new-password"
              required
              disabled={loading}
              className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500 disabled:opacity-50"
            />

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={loading || !temporaryPassword.trim()}
                className="text-sm font-medium text-brand-700 hover:underline disabled:opacity-50"
              >
                {loading ? "Please wait..." : "Confirm reset"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTemporaryPassword("");
                  setShowResetForm(false);
                }}
                disabled={loading}
                className="text-sm text-ink-500 hover:underline disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {dialog}
    </>
  );
}
