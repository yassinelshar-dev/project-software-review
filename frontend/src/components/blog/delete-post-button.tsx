"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, useConfirm, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";
import { revalidateBlogPaths } from "@/lib/blog/actions";

/**
 * Deletes an author's own blog post after explicit confirmation (BLG-04, GEN-03).
 */
export function DeletePostButton({
  postId,
  postTitle,
  redirectTo,
  size = "sm",
  variant = "danger",
}: {
  postId: string;
  postTitle: string;
  /** If provided, navigates here after deletion instead of refreshing the current page. */
  redirectTo?: string;
  size?: "sm" | "md" | "lg";
  variant?: "danger" | "secondary" | "ghost";
}) {
  const router = useRouter();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (deleting) return;
    const confirmed = await confirm({
      title: "Delete this post?",
      description: `“${postTitle}” and all of its comments and likes will be permanently removed. This cannot be undone.`,
      confirmLabel: "Delete post",
      cancelLabel: "Keep post",
      tone: "danger",
    });
    if (!confirmed) return;

    setDeleting(true);
    try {
      await apiFetch(`/posts/${postId}`, { method: "DELETE" });
      await revalidateBlogPaths(postId);
      toast.success("Post deleted.");
      if (redirectTo) {
        router.push(redirectTo);
      }
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Button
        variant={variant}
        size={size}
        loading={deleting}
        onClick={() => void handleDelete()}
      >
        Delete
      </Button>
      {dialog}
    </>
  );
}
