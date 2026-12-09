import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PostEditor } from "@/components/blog/post-editor";
import { Container, PageHeader } from "@/components/ui";
import { ApiError } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import type { Paginated } from "@/lib/api/types";
import type { MyItineraryOption, PostDetail } from "@/lib/blog/types";
import { routes } from "@/lib/routes";

export const metadata: Metadata = { title: "Edit Blog Post" };

/**
 * Edit Blog Post page (BLG-03, BLG-04, BLG-08, BLG-10, BLG-13).
 *
 * Rendering strategy: Dynamic SSR + Client Component (<PostEditor>).
 * Always loads the post from the authenticated owner-only endpoint
 * GET /api/posts/mine/:id so drafts and moderated posts can be edited safely
 * without ever using the public detail endpoint.
 */
export default async function EditPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let post: PostDetail;
  try {
    post = await serverFetch<PostDetail>(`/posts/mine/${id}`);
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 404 || err.status === 400) notFound();
      if (err.status === 403) redirect("/forbidden");
    }
    throw err;
  }

  let itineraries: MyItineraryOption[] = [];
  try {
    const res = await serverFetch<Paginated<MyItineraryOption>>("/itineraries", {
      query: { page: 1 },
      onAuthError: "throw",
    });
    itineraries = res.items;
  } catch {
    // Non-blocking: editor still works with any already-attached itinerary.
  }

  return (
    <Container size="md" className="space-y-6 py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500">
        <Link href={routes.myPosts} className="hover:text-brand-700 hover:underline">
          ← Back to My Posts
        </Link>
      </nav>

      <PageHeader
        title="Edit post"
        description="Update your story, tags, photos, itinerary link, or publication status."
      />

      <PostEditor mode="edit" initialPost={post} itineraries={itineraries} />
    </Container>
  );
}
