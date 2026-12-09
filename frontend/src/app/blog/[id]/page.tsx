import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CommentsSection } from "@/components/blog/comments-section";
import { LikeButton } from "@/components/blog/like-button";
import { PostAuthorActions } from "@/components/blog/post-author-actions";
import { ItineraryCard } from "@/components/shared/itinerary-card";
import { ReportButton } from "@/components/shared/report-button";
import { Card, Container } from "@/components/ui";
import { ApiError } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import { DELETED_USER_NAME, type PostDetail } from "@/lib/blog/types";
import { formatDate } from "@/lib/format";
import { routes } from "@/lib/routes";

/**
 * Individual public Blog post page (BLG-02, BLG-04..BLG-13).
 *
 * Rendering strategy: ISR (Incremental Static Regeneration, revalidate = 60s) + SEO.
 * Public post content is the same for every visitor, so we fetch with
 * `auth: false, next: { revalidate: 60 }` and never read cookies on the server.
 * Interactive / user-specific features (LikeButton, CommentsSection, ReportButton,
 * PostAuthorActions) are isolated in Client Components so no private or
 * personalized data is ever cached in the shared ISR response.
 */
export const revalidate = 60;

const getPublicPost = cache(async (id: string): Promise<PostDetail | null> => {
  try {
    return await serverFetch<PostDetail>(`/posts/${id}`, {
      auth: false,
      next: { revalidate: 60 },
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
      return null;
    }
    throw err;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const post = await getPublicPost(id);
  if (!post) {
    return { title: "Post not found" };
  }
  return {
    title: post.title,
    description: post.excerpt,
    openGraph: {
      title: post.title,
      description: post.excerpt,
      type: "article",
      publishedTime: post.publishedAt ?? undefined,
    },
  };
}

export default async function BlogPostDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const post = await getPublicPost(id);
  if (!post) notFound();

  const isDeletedAuthor = post.author.name === DELETED_USER_NAME;
  const publishedDate = post.publishedAt ?? post.updatedAt;

  return (
    <Container size="md" className="space-y-6 py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500">
        <Link href={routes.blog} className="hover:text-brand-700 hover:underline">
          ← Back to Blog
        </Link>
      </nav>

      <article className="space-y-6">
        <Card className="space-y-5">
          <header className="space-y-3 border-b border-line pb-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h1 className="break-words text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
                {post.title}
              </h1>
              <PostAuthorActions
                postId={post.id}
                authorId={post.author.id}
                postTitle={post.title}
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-500">
              <span>By</span>
              {isDeletedAuthor ? (
                <span className="font-medium text-ink-500">{DELETED_USER_NAME}</span>
              ) : (
                <Link
                  href={routes.author(post.author.id)}
                  className="font-medium text-ink-900 hover:text-brand-700 hover:underline"
                >
                  {post.author.name}
                </Link>
              )}
              <span aria-hidden>·</span>
              <time dateTime={publishedDate}>Published {formatDate(publishedDate)}</time>
            </div>

            {post.tags.length > 0 && (
              <ul aria-label="Post tags" className="flex flex-wrap gap-2 pt-1">
                {post.tags.map((tag) => (
                  <li key={tag}>
                    <Link
                      href={routes.blogTag(tag)}
                      className="inline-flex items-center rounded-full bg-brand-50 px-3 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-200 transition-colors hover:bg-brand-100"
                    >
                      #{tag}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </header>

          {/* Attached images (BLG-10) */}
          {post.images.length > 0 && (
            <div
              className={
                post.images.length === 1
                  ? "overflow-hidden rounded-lg border border-line bg-page"
                  : "grid gap-3 sm:grid-cols-2"
              }
            >
              {post.images.map((img, index) => (
                <figure
                  key={img.imageId}
                  className="overflow-hidden rounded-lg border border-line bg-page"
                >
                  {/* Backend-served upload via /api/uploads */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.url}
                    alt={`${post.title} — photo ${index + 1}`}
                    className={
                      post.images.length === 1
                        ? "max-h-[480px] w-full object-cover"
                        : "aspect-[4/3] w-full object-cover"
                    }
                  />
                </figure>
              ))}
            </div>
          )}

          {/* Safe plain-text rendering of user-generated body (no unsanitized HTML) */}
          <div className="whitespace-pre-wrap break-words text-base leading-relaxed text-ink-900">
            {post.body}
          </div>

          {/* Interactive like & report bar */}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <LikeButton postId={post.id} initialCount={post.likeCount} />
            <ReportButton targetType="post" targetId={post.id} />
          </footer>
        </Card>

        {/* Attached public itinerary (BLG-13 bonus) */}
        {post.itinerary && (
          <section aria-labelledby="attached-itinerary-heading" className="space-y-3">
            <h2
              id="attached-itinerary-heading"
              className="text-lg font-semibold text-ink-900"
            >
              Attached itinerary
            </h2>
            <ItineraryCard itinerary={post.itinerary} audience="public" />
          </section>
        )}
      </article>

      {/* Interactive comments (BLG-05, BLG-07, GEN-09) */}
      <CommentsSection
        postId={post.id}
        initialComments={post.comments}
        initialTotalCount={post.commentCount}
      />
    </Container>
  );
}
