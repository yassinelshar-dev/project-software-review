import type { Metadata } from "next";
import Link from "next/link";
import { BlogHeaderActions } from "@/components/blog/blog-header-actions";
import { BlogPostCard } from "@/components/blog/blog-post-card";
import {
  ButtonLink,
  Container,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
} from "@/components/ui";
import { ApiError } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import type { Paginated } from "@/lib/api/types";
import { parsePageParam } from "@/lib/blog/queries";
import { MAX_TAG_LENGTH, type PostSummary } from "@/lib/blog/types";
import { routes } from "@/lib/routes";

function normalizeRouteTag(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return raw.trim().toLowerCase();
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>;
}): Promise<Metadata> {
  const { tag } = await params;
  const normalized = normalizeRouteTag(tag);
  return {
    title: `#${normalized} — Travel Blog`,
    description: `Published travel blog posts tagged with #${normalized}.`,
  };
}

/**
 * Public Tag page (BLG-08).
 *
 * Rendering strategy: Public server rendering with fetch-level revalidation
 * (`auth: false, next: { revalidate: 60 }`) and dynamic SEO metadata.
 */
export default async function BlogTagPage({
  params,
  searchParams,
}: {
  params: Promise<{ tag: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { tag } = await params;
  const sp = await searchParams;
  const normalizedTag = normalizeRouteTag(tag);
  const page = parsePageParam(sp.page);
  const isInvalidTag = !normalizedTag || normalizedTag.length > MAX_TAG_LENGTH;

  let data: Paginated<PostSummary> | null = null;
  let errorMsg: string | null = null;

  if (!isInvalidTag) {
    try {
      data = await serverFetch<Paginated<PostSummary>>(
        `/tags/${encodeURIComponent(normalizedTag)}/posts`,
        {
          auth: false,
          query: { page },
          next: { revalidate: 60 },
        },
      );
    } catch (err) {
      errorMsg =
        err instanceof ApiError
          ? err.message
          : "Could not load posts for this tag. Please try again.";
    }
  }

  return (
    <Container className="space-y-6 py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500">
        <Link href={routes.blog} className="hover:text-brand-700 hover:underline">
          ← All Blog Posts
        </Link>
      </nav>

      <PageHeader
        title={`#${normalizedTag || "tag"}`}
        description={
          data
            ? `${data.meta.totalItems} published ${data.meta.totalItems === 1 ? "post" : "posts"} tagged with #${normalizedTag}`
            : "Published posts with this tag"
        }
        actions={<BlogHeaderActions />}
      />

      {isInvalidTag ? (
        <EmptyState
          icon="🏷️"
          title="Invalid tag"
          description={`Tags must be 1–${MAX_TAG_LENGTH} characters long.`}
          action={<ButtonLink href={routes.blog}>Browse all posts</ButtonLink>}
        />
      ) : errorMsg ? (
        <ErrorState
          title="Unable to load tag posts"
          message={errorMsg}
          action={<ButtonLink href={routes.blog}>Back to Blog</ButtonLink>}
        />
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon="🏷️"
          title={`No posts tagged #${normalizedTag}`}
          description="There are no published posts with this tag yet."
          action={<ButtonLink href={routes.blog}>Browse all posts</ButtonLink>}
        />
      ) : data ? (
        <>
          <div className="stagger grid gap-4 md:grid-cols-2">
            {data.items.map((post) => (
              <BlogPostCard key={post.id} post={post} />
            ))}
          </div>
          <Pagination meta={data.meta} basePath={routes.blogTag(normalizedTag)} />
        </>
      ) : null}
    </Container>
  );
}
