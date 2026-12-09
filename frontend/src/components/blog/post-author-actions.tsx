"use client";

import { ButtonLink } from "@/components/ui";
import { UserRole } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/auth-context";
import { routes } from "@/lib/routes";
import { DeletePostButton } from "./delete-post-button";

/**
 * Author-only edit and delete actions on the public post page (BLG-04).
 * Rendered as a Client Component so the public ISR page never caches or leaks
 * author-specific controls to other visitors.
 */
export function PostAuthorActions({
  postId,
  authorId,
  postTitle,
}: {
  postId: string;
  authorId: string;
  postTitle: string;
}) {
  const { user, status } = useAuth();

  if (status !== "authenticated" || user?.role !== UserRole.USER || user.id !== authorId) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ButtonLink href={routes.editPost(postId)} variant="secondary" size="sm">
        Edit post
      </ButtonLink>
      <DeletePostButton
        postId={postId}
        postTitle={postTitle}
        redirectTo={routes.myPosts}
        size="sm"
      />
    </div>
  );
}
