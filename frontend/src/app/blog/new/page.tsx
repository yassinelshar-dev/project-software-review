import type { Metadata } from "next";
import Link from "next/link";
import { PostEditor } from "@/components/blog/post-editor";
import { Container, PageHeader } from "@/components/ui";
import { serverFetch } from "@/lib/api/server";
import type { Paginated } from "@/lib/api/types";
import type { MyItineraryOption } from "@/lib/blog/types";
import { routes } from "@/lib/routes";

export const metadata: Metadata = { title: "Write a Blog Post" };

/**
 * Create Blog Post page (BLG-01, BLG-08, BLG-10, BLG-13).
 *
 * Rendering strategy: Dynamic SSR + Client Component (<PostEditor>).
 * Loads the authenticated user's itineraries on the server so the optional
 * BLG-13 selector is ready immediately without exposing private data publicly.
 */
export default async function NewPostPage() {
  let itineraries: MyItineraryOption[] = [];
  try {
    const res = await serverFetch<Paginated<MyItineraryOption>>("/itineraries", {
      query: { page: 1 },
      onAuthError: "throw",
    });
    itineraries = res.items;
  } catch {
    // Non-blocking: the user can still write and publish posts even if itineraries fail to load.
  }

  return (
    <Container size="md" className="space-y-6 py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500">
        <Link href={routes.myPosts} className="hover:text-brand-700 hover:underline">
          ← Back to My Posts
        </Link>
      </nav>

      <PageHeader
        title="Write a new post"
        description="Save a private draft any time or publish directly to the TravelPlanner blog."
      />

      <PostEditor mode="create" itineraries={itineraries} />
    </Container>
  );
}
