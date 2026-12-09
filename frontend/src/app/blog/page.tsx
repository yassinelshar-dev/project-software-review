import type { Metadata } from "next";
import Link from "next/link";
import { BlogHeaderActions } from "@/components/blog/blog-header-actions";
import { BlogPostCard } from "@/components/blog/blog-post-card";
import {
  Button,
  ButtonLink,
  Card,
  Container,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
} from "@/components/ui";
import { ApiError } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import type { Paginated } from "@/lib/api/types";
import { parsePageParam, parseStringParam } from "@/lib/blog/queries";
import {
  MAX_SEARCH_QUERY_LENGTH,
  MAX_TAG_LENGTH,
  type PostSummary,
} from "@/lib/blog/types";
import { routes } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Travel Blog",
  description:
    "Browse travel stories, destination guides, and community tips shared by fellow travellers.",
};

/**
 * Public Blog listing and search (BLG-02, BLG-08, BLG-09).
 *
 * Rendering strategy: Dynamic SSR.
 * Search queries (?q=), tag filters (?tag=) and pagination (?page=) vary per
 * request, so reading searchParams renders fresh results on the server while
 * calling the public endpoint with `auth: false` (no cookies leaked).
 */
export default async function BlogListingPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tag?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = parseStringParam(sp.q).slice(0, MAX_SEARCH_QUERY_LENGTH);
  const tag = parseStringParam(sp.tag).toLowerCase().slice(0, MAX_TAG_LENGTH);
  const page = parsePageParam(sp.page);
  const hasFilters = Boolean(q || tag);

  let data: Paginated<PostSummary> | null = null;
  let errorMsg: string | null = null;

  try {
    data = await serverFetch<Paginated<PostSummary>>("/posts", {
      auth: false,
      query: {
        q: q || undefined,
        tag: tag || undefined,
        page,
      },
    });
  } catch (err) {
    errorMsg =
      err instanceof ApiError
        ? err.message
        : "Could not load blog posts. Please try again.";
  }

  return (
    <Container className="space-y-6 py-8">
      <PageHeader
        title="Travel Blog"
        description="Stories, itineraries, and tips from the TravelPlanner community."
        actions={<BlogHeaderActions />}
      />

      {/* Search and tag filter form (BLG-08, BLG-09) */}
      <Card>
        <form method="GET" action={routes.blog} className="grid gap-3 sm:grid-cols-12 sm:items-end">
          <div className="space-y-1.5 sm:col-span-6">
            <label htmlFor="blog-search-q" className="block text-sm font-medium text-ink-700">
              Search posts
            </label>
            <input
              id="blog-search-q"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={MAX_SEARCH_QUERY_LENGTH}
              placeholder="Title, tag, or author name…"
              className="block h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-3">
            <label htmlFor="blog-search-tag" className="block text-sm font-medium text-ink-700">
              Filter by tag
            </label>
            <input
              id="blog-search-tag"
              name="tag"
              type="text"
              defaultValue={tag}
              maxLength={MAX_TAG_LENGTH}
              placeholder="e.g. egypt"
              className="block h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          <div className="flex flex-wrap gap-2 sm:col-span-3 sm:justify-end">
            <Button type="submit" className="flex-1 sm:flex-none">
              Search
            </Button>
            {hasFilters && (
              <ButtonLink href={routes.blog} variant="secondary">
                Clear
              </ButtonLink>
            )}
          </div>
        </form>

        {hasFilters && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs text-ink-500">
            <span>Active filters:</span>
            {q && (
              <span className="rounded-full bg-page px-2.5 py-0.5 font-medium text-ink-700 ring-1 ring-inset ring-line-strong">
                Keyword: “{q}” (sorted by likes + comments)
              </span>
            )}
            {tag && (
              <Link
                href={routes.blogTag(tag)}
                className="rounded-full bg-brand-50 px-2.5 py-0.5 font-medium text-brand-700 ring-1 ring-inset ring-brand-200 hover:bg-brand-100"
              >
                Tag: #{tag}
              </Link>
            )}
          </div>
        )}
      </Card>

      {errorMsg ? (
        <ErrorState
          title="Unable to load blog posts"
          message={errorMsg}
          action={<ButtonLink href={routes.blog}>Try again</ButtonLink>}
        />
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon="✍️"
          title={hasFilters ? "No matching posts found" : "No blog posts yet"}
          description={
            hasFilters
              ? "Try a different keyword or remove your tag filter to see all published stories."
              : "Be the first traveller to publish a story on the TravelPlanner blog."
          }
          action={
            hasFilters ? (
              <ButtonLink href={routes.blog} variant="secondary">
                Show all posts
              </ButtonLink>
            ) : (
              <ButtonLink href={routes.newPost}>Write a post</ButtonLink>
            )
          }
        />
      ) : data ? (
        <>
          <div className="stagger grid gap-4 md:grid-cols-2">
            {data.items.map((post) => (
              <BlogPostCard key={post.id} post={post} />
            ))}
          </div>

          <Pagination
            meta={data.meta}
            basePath={routes.blog}
            query={{ q: q || undefined, tag: tag || undefined }}
          />
        </>
      ) : null}
    </Container>
  );
}
