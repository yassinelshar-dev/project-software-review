import type { Metadata } from "next";
import Link from "next/link";
import { DeletePostButton } from "@/components/blog/delete-post-button";
import {
  Badge,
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
import { parsePageParam } from "@/lib/blog/queries";
import { PostStatus, type PostSummary } from "@/lib/blog/types";
import { formatDate } from "@/lib/format";
import { routes } from "@/lib/routes";

export const metadata: Metadata = { title: "My Blog Posts" };

/**
 * Authenticated My Posts & Draft Management page (BLG-03, BLG-04).
 *
 * Rendering strategy: Dynamic SSR.
 * Private per-user data (drafts, published and moderated posts) read with the
 * visitor's session cookies via GET /api/posts/mine; never cached publicly.
 */
export default async function MyPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = parsePageParam(sp.page);

  let data: Paginated<PostSummary> | null = null;
  let errorMsg: string | null = null;

  try {
    data = await serverFetch<Paginated<PostSummary>>("/posts/mine", {
      query: { page },
    });
  } catch (err) {
    errorMsg =
      err instanceof ApiError
        ? err.message
        : "Could not load your posts. Please try again.";
  }

  return (
    <Container className="space-y-6 py-8">
      <PageHeader
        title="My Blog Posts"
        description="Manage your drafts and published travel stories."
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={routes.blog} variant="secondary">
              Browse blog
            </ButtonLink>
            <ButtonLink href={routes.newPost}>Write a post</ButtonLink>
          </div>
        }
      />

      {errorMsg ? (
        <ErrorState
          title="Unable to load your posts"
          message={errorMsg}
          action={<ButtonLink href={routes.myPosts}>Try again</ButtonLink>}
        />
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon="📝"
          title={page > 1 ? "No posts on this page" : "You haven't written any posts yet"}
          description={
            page > 1
              ? "Go back to the first page to see your posts."
              : "Start a draft or publish your first travel story to share with the community."
          }
          action={
            page > 1 ? (
              <ButtonLink href={routes.myPosts} variant="secondary">
                First page
              </ButtonLink>
            ) : (
              <ButtonLink href={routes.newPost}>Create your first post</ButtonLink>
            )
          }
        />
      ) : data ? (
        <>
          <ul className="stagger space-y-4">
            {data.items.map((post) => {
              const isPublished = post.status === PostStatus.PUBLISHED;
              return (
                <li key={post.id}>
                  <Card>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={isPublished ? "success" : "warning"}>
                            {isPublished ? "Published" : "Draft"}
                          </Badge>
                          {post.hidden && <Badge tone="danger">Hidden by admin</Badge>}
                          <span className="text-xs text-ink-500">
                            {isPublished && post.publishedAt
                              ? `Published ${formatDate(post.publishedAt)}`
                              : `Last edited ${formatDate(post.updatedAt)}`}
                          </span>
                        </div>

                        <h2 className="break-words text-lg font-semibold text-ink-900">
                          <Link
                            href={routes.editPost(post.id)}
                            className="hover:text-brand-700 hover:underline"
                          >
                            {post.title}
                          </Link>
                        </h2>

                        <p className="line-clamp-2 break-words text-sm text-ink-700">
                          {post.excerpt}
                        </p>

                        {post.tags.length > 0 && (
                          <ul className="flex flex-wrap gap-1.5">
                            {post.tags.map((tag) => (
                              <li key={tag}>
                                <Link
                                  href={routes.blogTag(tag)}
                                  className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-200 hover:bg-brand-100"
                                >
                                  #{tag}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}

                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-ink-500">
                          <span>♥ {post.likeCount} likes</span>
                          <span>💬 {post.commentCount} comments</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                        <ButtonLink href={routes.editPost(post.id)} variant="secondary" size="sm">
                          {isPublished ? "Edit" : "Continue editing"}
                        </ButtonLink>
                        {isPublished && !post.hidden && (
                          <ButtonLink href={routes.post(post.id)} variant="ghost" size="sm">
                            View public post
                          </ButtonLink>
                        )}
                        <DeletePostButton postId={post.id} postTitle={post.title} size="sm" />
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>

          <Pagination meta={data.meta} basePath={routes.myPosts} />
        </>
      ) : null}
    </Container>
  );
}
