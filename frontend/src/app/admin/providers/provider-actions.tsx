
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConfirm, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";

interface Provider {
  id: string;
  name: string;
  status: "active" | "deactivated";
}

export function ProviderActions({
  provider,
  type,
}: {
  provider: Provider;
  type: "airline" | "hotel";
}) {
  const router = useRouter();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [loading, setLoading] = useState(false);

  const isDeactivated = provider.status === "deactivated";
  const action = isDeactivated ? "reactivate" : "deactivate";

  async function handleAction() {
    const approved = await confirm({
      title: isDeactivated ? "Reactivate provider?" : "Deactivate provider?",
      description: isDeactivated
        ? `Reactivate ${provider.name}?`
        : `Deactivate ${provider.name}? This may affect its availability.`,
      confirmLabel: isDeactivated ? "Reactivate" : "Deactivate",
      tone: isDeactivated ? "primary" : "danger",
    });

    if (!approved) return;

    setLoading(true);

    try {
      await apiFetch(
        `/admin/providers/${type}/${encodeURIComponent(provider.id)}/${action}`,
        { method: "PATCH" },
      );

      toast.success(
        `${provider.name} was ${isDeactivated ? "reactivated" : "deactivated"}.`,
      );
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleAction}
        disabled={loading}
        className={
          isDeactivated
            ? "text-sm font-medium text-success-700 hover:underline disabled:opacity-50"
            : "text-sm font-medium text-danger-700 hover:underline disabled:opacity-50"
        }
      >
        {loading
          ? "Please wait..."
          : isDeactivated
            ? "Reactivate"
            : "Deactivate"}
      </button>
      {dialog}
    </>
  );
}
