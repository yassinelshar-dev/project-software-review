"use client";

import { ButtonLink } from "@/components/ui";
import { UserRole } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/auth-context";
import { routes } from "@/lib/routes";

/**
 * Auth-aware actions for the Blog header (BLG-01, BLG-03).
 * Kept as a small Client Component so public blog pages do not need to read
 * cookies on the server just to render "Write a post" / "My posts".
 */
export function BlogHeaderActions() {
  const { user, status } = useAuth();

  if (status === "loading") {
    return <div className="h-10 w-36 animate-pulse rounded-lg bg-page" aria-hidden />;
  }

  if (user?.role === UserRole.USER) {
    return (
      <div className="flex flex-wrap gap-2">
        <ButtonLink href={routes.myPosts} variant="secondary">
          My posts
        </ButtonLink>
        <ButtonLink href={routes.newPost}>Write a post</ButtonLink>
      </div>
    );
  }

  if (!user) {
    return (
      <ButtonLink href={routes.login(routes.newPost)} variant="secondary">
        Log in to write
      </ButtonLink>
    );
  }

  // Admins and moderators can browse posts, but only UserRole.USER may publish.
  return null;
}
