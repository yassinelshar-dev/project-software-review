"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ReportButton } from "@/components/shared/report-button";
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Pagination,
  Spinner,
  TextAreaField,
  useConfirm,
  useToast,
} from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import { UserRole, type Paginated } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/auth-context";
import { revalidateBlogPaths } from "@/lib/blog/actions";
import {
  DELETED_USER_NAME,
  MAX_COMMENT_LENGTH,
  type CommentItem,
} from "@/lib/blog/types";
import { formatDateTime } from "@/lib/format";
import { routes } from "@/lib/routes";

/**
 * Interactive comments section on a published post (BLG-05, BLG-07, GEN-03, GEN-05, GEN-09).
 * Comments are displayed oldest first, 10 per page.
 */
export function CommentsSection({
  postId,
  initialComments,
  initialTotalCount,
}: {
  postId: string;
  initialComments: Paginated<CommentItem>;
  initialTotalCount: number;
}) {
  const { user, status } = useAuth();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const [items, setItems] = useState<CommentItem[]>(initialComments.items);
  const [meta, setMeta] = useState(initialComments.meta);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [loadingPage, setLoadingPage] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // New comment form
  const [newBody, setNewBody] = useState("");
  const [newError, setNewError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  // Editing an existing comment
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [editError, setEditError] = useState<string | undefined>();
  const [savingEdit, setSavingEdit] = useState(false);

  // Deleting a comment
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const canComment = status === "authenticated" && user?.role === UserRole.USER;

  async function loadPage(page: number) {
    setLoadingPage(true);
    setLoadError(null);
    try {
      const data = await apiFetch<Paginated<CommentItem>>(`/posts/${postId}/comments`, {
        query: { page },
        redirectOnSessionEnd: false,
      });
      setItems(data.items);
      setMeta(data.meta);
      setTotalCount(data.meta.totalItems);
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoadingPage(false);
    }
  }

  function validateBody(value: string): string | undefined {
    const trimmed = value.trim();
    if (!trimmed) return "Please write a comment before posting.";
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      return `Comments must be at most ${MAX_COMMENT_LENGTH} characters.`;
    }
    return undefined;
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const validationError = validateBody(newBody);
    if (validationError) {
      setNewError(validationError);
      return;
    }

    setSubmitting(true);
    setNewError(undefined);
    try {
      await apiFetch<CommentItem>(`/posts/${postId}/comments`, {
        method: "POST",
        body: { body: newBody.trim() },
      });
      setNewBody("");
      toast.success("Comment posted.");
      void revalidateBlogPaths(postId, "post");

      // Comments are chronological (oldest first), so the newly created comment
      // lives on the last page. Jump to the updated last page so the author sees it.
      const nextTotal = totalCount + 1;
      const lastPage = Math.max(1, Math.ceil(nextTotal / (meta.pageSize || 10)));
      await loadPage(lastPage);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.body) {
        setNewError(err.fieldErrors.body);
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(comment: CommentItem) {
    setEditingId(comment.id);
    setEditBody(comment.body);
    setEditError(undefined);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditBody("");
    setEditError(undefined);
  }

  async function handleSaveEdit(commentId: string) {
    if (savingEdit) return;
    const validationError = validateBody(editBody);
    if (validationError) {
      setEditError(validationError);
      return;
    }

    setSavingEdit(true);
    setEditError(undefined);
    try {
      const updated = await apiFetch<CommentItem>(`/comments/${commentId}`, {
        method: "PATCH",
        body: { body: editBody.trim() },
      });
      setItems((prev) => prev.map((c) => (c.id === commentId ? updated : c)));
      cancelEdit();
      toast.success("Comment updated.");
      void revalidateBlogPaths(postId, "post");
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.body) {
        setEditError(err.fieldErrors.body);
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(comment: CommentItem) {
    if (deletingId) return;
    const confirmed = await confirm({
      title: "Delete this comment?",
      description: "This comment will be permanently removed.",
      confirmLabel: "Delete comment",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    setDeletingId(comment.id);
    try {
      await apiFetch(`/comments/${comment.id}`, { method: "DELETE" });
      toast.success("Comment deleted.");
      void revalidateBlogPaths(postId, "post");
      if (editingId === comment.id) cancelEdit();

      const targetPage = items.length === 1 && meta.page > 1 ? meta.page - 1 : meta.page;
      await loadPage(targetPage);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section aria-labelledby="comments-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="comments-heading" className="text-lg font-semibold text-ink-900">
          Comments ({totalCount})
        </h2>
        {loadingPage && (
          <span className="inline-flex items-center gap-2 text-xs text-ink-500">
            <Spinner size="sm" /> Loading comments…
          </span>
        )}
      </div>

      {loadError && (
        <Alert tone="error" title="Could not load comments">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{loadError}</span>
            <Button size="sm" variant="secondary" onClick={() => void loadPage(meta.page)}>
              Try again
            </Button>
          </div>
        </Alert>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon="💬"
          title="No comments yet"
          description="Be the first traveller to share a thought or question about this post."
        />
      ) : (
        <ol className="space-y-3">
          {items.map((comment) => {
            const isOwn = canComment && user?.id === comment.author.id;
            const isDeletedAuthor = comment.author.name === DELETED_USER_NAME;
            const isEdited = comment.updatedAt !== comment.createdAt;
            const isEditing = editingId === comment.id;

            return (
              <li key={comment.id}>
                <Card className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      {isDeletedAuthor ? (
                        <span className="font-semibold text-ink-500">{DELETED_USER_NAME}</span>
                      ) : (
                        <Link
                          href={routes.author(comment.author.id)}
                          className="font-semibold text-ink-900 hover:text-brand-700 hover:underline"
                        >
                          {comment.author.name}
                        </Link>
                      )}
                      <span className="text-ink-400" aria-hidden>
                        ·
                      </span>
                      <time dateTime={comment.createdAt} className="text-xs text-ink-500">
                        {formatDateTime(comment.createdAt)}
                      </time>
                      {isEdited && <span className="text-xs text-ink-400">(edited)</span>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {isOwn && !isEditing && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => startEdit(comment)}
                            disabled={deletingId === comment.id}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            loading={deletingId === comment.id}
                            onClick={() => void handleDelete(comment)}
                            className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
                          >
                            Delete
                          </Button>
                        </>
                      )}
                      {!isOwn && <ReportButton targetType="comment" targetId={comment.id} />}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="mt-3 space-y-3">
                      <TextAreaField
                        label="Edit comment"
                        rows={3}
                        value={editBody}
                        onChange={(e) => {
                          setEditBody(e.target.value);
                          setEditError(undefined);
                        }}
                        error={editError}
                        hint={`${editBody.trim().length} / ${MAX_COMMENT_LENGTH} characters`}
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          loading={savingEdit}
                          onClick={() => void handleSaveEdit(comment.id)}
                        >
                          Save changes
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={savingEdit}
                          onClick={cancelEdit}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-700">
                      {comment.body}
                    </p>
                  )}
                </Card>
              </li>
            );
          })}
        </ol>
      )}

      <Pagination meta={meta} onPage={(p) => void loadPage(p)} />

      {/* Add comment box */}
      <Card title="Add a comment">
        {status === "loading" ? (
          <div className="h-20 animate-pulse rounded-lg bg-page" aria-hidden />
        ) : canComment ? (
          <form onSubmit={(e) => void handleCreate(e)} noValidate className="space-y-3">
            <TextAreaField
              label="Your comment"
              required
              rows={3}
              placeholder="Share your thoughts, tips, or questions…"
              value={newBody}
              onChange={(e) => {
                setNewBody(e.target.value);
                setNewError(undefined);
              }}
              error={newError}
              hint={`${newBody.trim().length} / ${MAX_COMMENT_LENGTH} characters`}
            />
            <div className="flex justify-end">
              <Button type="submit" loading={submitting}>
                Post comment
              </Button>
            </div>
          </form>
        ) : status === "guest" ? (
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <p className="text-sm text-ink-500">
              Log in to join the conversation and leave a comment.
            </p>
            <ButtonLink href={routes.login(routes.post(postId))} size="sm">
              Log in to comment
            </ButtonLink>
          </div>
        ) : (
          <p className="text-sm text-ink-500">
            Comments are available to traveller accounts.
          </p>
        )}
      </Card>

      {dialog}
    </section>
  );
}
