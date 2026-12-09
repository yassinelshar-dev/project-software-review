import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthorPagination } from "@/components/blog/author-pagination";
import { BlogPostCard } from "@/components/blog/blog-post-card";
import { ItineraryCard } from "@/components/shared/itinerary-card";
import { Card, Container, EmptyState } from "@/components/ui";
import { ApiError } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import { parsePageParam } from "@/lib/blog/queries";
import type { AuthorPageData } from "@/lib/blog/types";
import { formatDate } from "@/lib/format";
import { routes } from "@/lib/routes";

/**
 * Public Author Page (BLG-12, ACC-12).
 *
 * Rendering strategy: ISR / public server fetch (`auth: false, next: { revalidate: 60 }`)
 * with SEO metadata. Never reads cookies so public author profiles are safely
 * cached without leaking private itineraries or drafts. Deactivated or missing
 * authors return 404 from the backend and render the not-found page.
 */
export const revalidate = 60;

const getAuthorPage = cache(
  async (
    id: string,
    postsPage: number,
    itinerariesPage: number,
  ): Promise<AuthorPageData | null> => {
    try {
      return await serverFetch<AuthorPageData>(`/authors/${id}`, {
        auth: false,
        query: { postsPage, itinerariesPage },
        next: { revalidate: 60 },
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
        return null;
      }
      throw err;
    }
  },
);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const author = await getAuthorPage(id, 1, 1);
  if (!author) return { title: "Author not found" };
  return {
    title: `${author.name} — Author Profile`,
    description: `Read published travel blog posts and public itineraries by ${author.name}.`,
  };
}

export default async function AuthorProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ postsPage?: string; itinerariesPage?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const postsPage = parsePageParam(sp.postsPage);
  const itinerariesPage = parsePageParam(sp.itinerariesPage);

  const author = await getAuthorPage(id, postsPage, itinerariesPage);
  if (!author) notFound();

  const initial = author.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <Container className="space-y-8 py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500">
        <Link href={routes.blog} className="hover:text-brand-700 hover:underline">
          ← Back to Blog
        </Link>
      </nav>

      {/* Author summary header */}
      <Card>
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <div
            aria-hidden
            className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-100 text-xl font-bold text-brand-700"
          >
            {initial}
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-ink-900">{author.name}</h1>
            <p className="text-sm text-ink-500">
              Joined <time dateTime={author.joinedAt}>{formatDate(author.joinedAt)}</time>
              <span className="mx-2" aria-hidden>
                ·
              </span>
              {author.posts.meta.totalItems} published{" "}
              {author.posts.meta.totalItems === 1 ? "post" : "posts"}
              <span className="mx-2" aria-hidden>
                ·
              </span>
              {author.itineraries.meta.totalItems} public{" "}
              {author.itineraries.meta.totalItems === 1 ? "itinerary" : "itineraries"}
            </p>
          </div>
        </div>
      </Card>

      {/* Published blog posts */}
      <section aria-labelledby="author-posts-heading" className="space-y-4">
        <h2 id="author-posts-heading" className="text-xl font-semibold text-ink-900">
          Published blog posts ({author.posts.meta.totalItems})
        </h2>

        {author.posts.items.length === 0 ? (
          <EmptyState
            icon="✍️"
            title="No published posts yet"
            description={`${author.name} has not published any blog posts yet.`}
          />
        ) : (
          <>
            <div className="stagger grid gap-4 md:grid-cols-2">
              {author.posts.items.map((post) => (
                <BlogPostCard key={post.id} post={post} hideAuthor />
              ))}
            </div>
            <AuthorPagination
              authorId={author.id}
              meta={author.posts.meta}
              section="posts"
              postsPage={postsPage}
              itinerariesPage={itinerariesPage}
            />
          </>
        )}
      </section>

      {/* Public itineraries (reusing Nour's ItineraryCard with audience="public") */}
      <section aria-labelledby="author-itineraries-heading" className="space-y-4">
        <h2 id="author-itineraries-heading" className="text-xl font-semibold text-ink-900">
          Public itineraries ({author.itineraries.meta.totalItems})
        </h2>

        {author.itineraries.items.length === 0 ? (
          <EmptyState
            icon="🗺️"
            title="No public itineraries yet"
            description={`${author.name} has not shared any public itineraries yet.`}
          />
        ) : (
          <>
            <div className="stagger grid gap-4 md:grid-cols-2">
              {author.itineraries.items.map((itinerary) => (
                <ItineraryCard
                  key={itinerary.id}
                  itinerary={itinerary}
                  audience="public"
                />
              ))}
            </div>
            <AuthorPagination
              authorId={author.id}
              meta={author.itineraries.meta}
              section="itineraries"
              postsPage={postsPage}
              itinerariesPage={itinerariesPage}
            />
          </>
        )}
      </section>
    </Container>
  );
}
