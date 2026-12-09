"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";

/**
 * Purges public ISR caches for Blog pages right after a mutation, so edited or
 * deleted content is never served from the stale 60s ISR cache.
 *
 * - scope "all" (publish, edit, delete, image/itinerary change): the post page,
 *   the listing, every tag page and every author page.
 * - scope "post" (like, comment): only that post's page. Like and comment
 *   counts on tag and author pages may lag by up to 60s, which keeps ISR useful.
 *
 * Server Actions are public HTTP endpoints, so only logged-in users may trigger
 * a purge.
 */
export async function revalidateBlogPaths(postId?: string, scope: "all" | "post" = "all") {
  if (!(await getCurrentUser())) return;

  if (postId) revalidatePath(`/blog/${postId}`);
  if (scope === "post") return;

  revalidatePath("/blog");
  revalidatePath("/blog/tags/[tag]", "page");
  revalidatePath("/authors/[id]", "page");
}
