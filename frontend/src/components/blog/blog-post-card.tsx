import Link from "next/link";
import { Card } from "@/components/ui";
import { DELETED_USER_NAME, type PostSummary } from "@/lib/blog/types";
import { formatDate } from "@/lib/format";
import { routes } from "@/lib/routes";

/**
 * Reusable public blog post card (BLG-02, BLG-08, BLG-09, BLG-12).
 * Server-safe: renders only public data returned by the backend without
 * client-side score calculation or session access.
 */
export function BlogPostCard({
  post,
  hideAuthor = false,
}: {
  post: PostSummary;
  hideAuthor?: boolean;
}) {
  const isDeletedAuthor = post.author.name === DELETED_USER_NAME;
  const displayDate = post.publishedAt ?? post.updatedAt;

  return (
    <Card className="flex h-full flex-col transition-shadow hover:shadow-md">
      <div className="flex flex-1 flex-col gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-500">
            {!hideAuthor && (
              <>
                {isDeletedAuthor ? (
                  <span className="font-medium text-ink-500">{DELETED_USER_NAME}</span>
                ) : (
                  <Link
                    href={routes.author(post.author.id)}
                    className="font-medium text-ink-700 hover:text-brand-700 hover:underline"
                  >
                    {post.author.name}
                  </Link>
                )}
                <span aria-hidden>·</span>
              </>
            )}
            <time dateTime={displayDate}>{formatDate(displayDate)}</time>
          </div>

          <h2 className="text-lg font-semibold leading-snug text-ink-900">
            <Link
              href={routes.post(post.id)}
              className="break-words hover:text-brand-700 hover:underline"
            >
              {post.title}
            </Link>
          </h2>
        </div>

        <p className="line-clamp-3 break-words text-sm leading-relaxed text-ink-700">
          {post.excerpt}
        </p>

        {post.tags.length > 0 && (
          <ul aria-label="Post tags" className="flex flex-wrap gap-1.5">
            {post.tags.map((tag) => (
              <li key={tag}>
                <Link
                  href={routes.blogTag(tag)}
                  className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-200 transition-colors hover:bg-brand-100"
                >
                  #{tag}
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3 text-xs text-ink-500">
          <div className="flex items-center gap-4">
            <span aria-label={`${post.likeCount} likes`}>
              <span aria-hidden>♥</span> {post.likeCount}
            </span>
            <span aria-label={`${post.commentCount} comments`}>
              <span aria-hidden>💬</span> {post.commentCount}
            </span>
          </div>
          <Link
            href={routes.post(post.id)}
            className="font-medium text-brand-700 hover:text-brand-800 hover:underline"
          >
            Read post →
          </Link>
        </div>
      </div>
    </Card>
  );
}
