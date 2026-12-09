"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { ImageUpload, type UploadedImage } from "@/components/shared/image-upload";
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  SelectField,
  TextAreaField,
  TextField,
  useToast,
} from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import { revalidateBlogPaths } from "@/lib/blog/actions";
import {
  MAX_POST_IMAGES,
  MAX_POST_TAGS,
  MAX_TAG_LENGTH,
  PostStatus,
  type MyItineraryOption,
  type PostDetail,
  type PostImage,
} from "@/lib/blog/types";
import { routes } from "@/lib/routes";
import { DeletePostButton } from "./delete-post-button";

/**
 * Reusable Blog post editor for creating and editing posts (BLG-01, BLG-04, BLG-08, BLG-10, BLG-13).
 *
 * Image attachment safety:
 * - On new posts, images uploaded through <ImageUpload type="post"> are held in `pendingImages`
 *   until the user clicks Save Draft or Publish. That guarantees uploading multiple images never
 *   creates duplicate posts and never publishes an incomplete post.
 * - Once the post is created, `activePostId` is remembered so retrying after any recoverable
 *   error updates the existing post instead of creating a second one.
 */
export function PostEditor({
  mode,
  initialPost,
  itineraries,
}: {
  mode: "create" | "edit";
  initialPost?: PostDetail;
  itineraries: MyItineraryOption[];
}) {
  const router = useRouter();
  const toast = useToast();

  const [activePostId, setActivePostId] = useState<string | null>(initialPost?.id ?? null);
  const [currentStatus, setCurrentStatus] = useState<PostStatus>(
    initialPost?.status ?? PostStatus.DRAFT,
  );
  const [isHidden, setIsHidden] = useState<boolean>(Boolean(initialPost?.hidden));
  const [title, setTitle] = useState(initialPost?.title ?? "");
  const [body, setBody] = useState(initialPost?.body ?? "");
  const [tags, setTags] = useState<string[]>(initialPost?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [tagError, setTagError] = useState<string | undefined>();

  // Images already attached to the post on the backend
  const [attachedImages, setAttachedImages] = useState<PostImage[]>(initialPost?.images ?? []);
  // Images uploaded in create mode before the post exists
  const [pendingImages, setPendingImages] = useState<UploadedImage[]>([]);
  const [uploadResetKey, setUploadResetKey] = useState(0);
  const [imageBusy, setImageBusy] = useState(false);
  const [removingImageId, setRemovingImageId] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const attachingIdsRef = useRef<Set<string>>(new Set());

  // BLG-13: attached itinerary
  const [savedItineraryId, setSavedItineraryId] = useState<string>(
    initialPost?.itinerary?.id ?? "",
  );
  const [selectedItineraryId, setSelectedItineraryId] = useState<string>(
    initialPost?.itinerary?.id ?? "",
  );

  // Submission & validation state
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<PostStatus | null>(null);

  // Ensure an already-attached itinerary stays in the dropdown even if it wasn't on page 1
  const itineraryOptions: MyItineraryOption[] = (() => {
    if (
      initialPost?.itinerary &&
      !itineraries.some((i) => i.id === initialPost.itinerary?.id)
    ) {
      return [
        {
          id: initialPost.itinerary.id,
          title: initialPost.itinerary.title,
          countries: initialPost.itinerary.countries,
          dayCount: initialPost.itinerary.dayCount,
          startDate: initialPost.itinerary.startDate,
          visibility: initialPost.itinerary.visibility,
        },
        ...itineraries,
      ];
    }
    return itineraries;
  })();

  const selectedItinerary = itineraryOptions.find((i) => i.id === selectedItineraryId);
  const remainingImageSlots = Math.max(0, MAX_POST_IMAGES - attachedImages.length);

  function addTag(rawValue?: string) {
    const raw = (rawValue ?? tagInput).trim().toLowerCase();
    if (!raw) {
      setTagError("Enter a tag before adding.");
      return;
    }
    if (raw.length > MAX_TAG_LENGTH) {
      setTagError(`Each tag must be at most ${MAX_TAG_LENGTH} characters.`);
      return;
    }
    if (tags.includes(raw)) {
      setTagError(`Tag “${raw}” is already added.`);
      return;
    }
    if (tags.length >= MAX_POST_TAGS) {
      setTagError(`You can add at most ${MAX_POST_TAGS} tags per post.`);
      return;
    }
    setTags((prev) => [...prev, raw]);
    setTagInput("");
    setTagError(undefined);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.tags;
      return next;
    });
  }

  function removeTag(tagToRemove: string) {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
    setTagError(undefined);
  }

  function handleTagKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (tagInput.trim()) addTag();
    }
  }

  async function handleImageUploadChange(uploaded: UploadedImage[]) {
    setImageError(null);

    // If the post does not exist yet, hold uploads in pending state until save/publish.
    if (!activePostId) {
      setPendingImages(uploaded);
      return;
    }

    // Post already exists: attach any newly uploaded image that isn't attached yet.
    const existingIds = new Set(attachedImages.map((img) => img.imageId));
    const toAttach = uploaded.filter(
      (img) => !existingIds.has(img.id) && !attachingIdsRef.current.has(img.id),
    );
    if (toAttach.length === 0) return;

    setImageBusy(true);
    let latestImages = attachedImages;
    const errors: string[] = [];

    for (const img of toAttach) {
      if (latestImages.length >= MAX_POST_IMAGES) {
        errors.push(`Maximum ${MAX_POST_IMAGES} images per post reached.`);
        break;
      }
      attachingIdsRef.current.add(img.id);
      try {
        const updated = await apiFetch<PostDetail>(`/posts/${activePostId}/images`, {
          method: "POST",
          body: { imageId: img.id },
        });
        latestImages = updated.images;
        setAttachedImages(updated.images);
      } catch (err) {
        errors.push(errorMessage(err));
      } finally {
        attachingIdsRef.current.delete(img.id);
      }
    }

    setImageBusy(false);
    // Reset ImageUpload's internal preview list so attached images are only shown once above.
    setUploadResetKey((k) => k + 1);
    if (errors.length > 0) {
      setImageError(errors.join(" "));
      toast.error(errors[0]);
    } else {
      void revalidateBlogPaths(activePostId);
      toast.success(
        toAttach.length === 1 ? "Image attached to post." : `${toAttach.length} images attached.`,
      );
    }
  }

  async function handleDetachImage(imageId: string) {
    if (!activePostId || removingImageId) return;
    setRemovingImageId(imageId);
    setImageError(null);
    try {
      const updated = await apiFetch<PostDetail>(`/posts/${activePostId}/images/${imageId}`, {
        method: "DELETE",
      });
      setAttachedImages(updated.images);
      void revalidateBlogPaths(activePostId);
      toast.success("Image removed.");
    } catch (err) {
      const msg = errorMessage(err);
      setImageError(msg);
      toast.error(msg);
    } finally {
      setRemovingImageId(null);
    }
  }

  function validateForm(): boolean {
    const errors: Record<string, string> = {};
    if (!title.trim()) errors.title = "Title is required.";
    if (!body.trim()) errors.body = "Post content is required.";
    if (tags.length > MAX_POST_TAGS) {
      errors.tags = `At most ${MAX_POST_TAGS} tags are allowed.`;
    }
    const invalidTag = tags.find((t) => !t.trim() || t.length > MAX_TAG_LENGTH);
    if (invalidTag !== undefined) {
      errors.tags = `Each tag must be 1–${MAX_TAG_LENGTH} characters.`;
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(targetStatus: PostStatus) {
    if (submitting || imageBusy) return;
    setFormError(null);
    setImageError(null);

    if (!validateForm()) return;

    setSubmitting(targetStatus);
    try {
      let postId = activePostId;
      const needsAttachmentsBeforePublish =
        !postId &&
        targetStatus === PostStatus.PUBLISHED &&
        (pendingImages.length > 0 || Boolean(selectedItineraryId));

      let latestHidden = isHidden;

      // 1. Create or update the post text/tags/status
      if (!postId) {
        const created = await apiFetch<PostDetail>("/posts", {
          method: "POST",
          body: {
            title: title.trim(),
            body,
            tags,
            status: needsAttachmentsBeforePublish ? PostStatus.DRAFT : targetStatus,
          },
        });
        postId = created.id;
        latestHidden = Boolean(created.hidden);
        setActivePostId(created.id);
        setCurrentStatus(created.status);
        setIsHidden(latestHidden);
        setAttachedImages(created.images);
      } else {
        const updated = await apiFetch<PostDetail>(`/posts/${postId}`, {
          method: "PATCH",
          body: {
            title: title.trim(),
            body,
            tags,
            status: targetStatus,
          },
        });
        latestHidden = Boolean(updated.hidden);
        setCurrentStatus(updated.status);
        setIsHidden(latestHidden);
        setAttachedImages(updated.images);
      }

      // 2. Attach any pending images from create mode
      if (pendingImages.length > 0) {
        const remainingPending: UploadedImage[] = [];
        let latestImages = attachedImages;

        for (const img of pendingImages) {
          try {
            const updated = await apiFetch<PostDetail>(`/posts/${postId}/images`, {
              method: "POST",
              body: { imageId: img.id },
            });
            latestImages = updated.images;
            setAttachedImages(updated.images);
          } catch (err) {
            remainingPending.push(img);
            setImageError(errorMessage(err));
          }
        }
        setPendingImages(remainingPending);
        if (remainingPending.length === 0) {
          setUploadResetKey((k) => k + 1);
        } else {
          // Stop before publishing so an incomplete post isn't published by mistake.
          setFormError(
            "Your draft was saved, but one or more images could not be attached. Please review the image error and try again.",
          );
          setSubmitting(null);
          return;
        }
        void latestImages;
      }

      // 3. Attach or detach itinerary if changed (BLG-13)
      if (selectedItineraryId !== savedItineraryId) {
        await apiFetch<PostDetail>(`/posts/${postId}/itinerary`, {
          method: "PATCH",
          body: { itineraryId: selectedItineraryId || null },
        });
        setSavedItineraryId(selectedItineraryId);
      }

      // 4. Finalize publish if we created as draft first to attach images/itinerary safely
      if (needsAttachmentsBeforePublish) {
        const published = await apiFetch<PostDetail>(`/posts/${postId}`, {
          method: "PATCH",
          body: { status: PostStatus.PUBLISHED },
        });
        setCurrentStatus(published.status);
      }

      await revalidateBlogPaths(postId);

      toast.success(
        latestHidden
          ? "Post saved. It remains hidden by an admin."
          : targetStatus === PostStatus.PUBLISHED
            ? mode === "create"
              ? "Post published!"
              : "Post saved and published."
            : "Draft saved.",
      );

      if (targetStatus === PostStatus.PUBLISHED && !latestHidden) {
        router.push(routes.post(postId));
      } else {
        router.push(routes.myPosts);
      }
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors);
        setFormError(err.message);
        toast.error(err.message);
      } else {
        const msg = errorMessage(err);
        setFormError(msg);
        toast.error(msg);
      }
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div className="space-y-6">
      {isHidden && (
        <Alert tone="warning" title="Hidden by admin">
          This post was hidden by an administrator and is not visible on public pages. You can
          still edit or delete it here, but saving or republishing will not restore public
          visibility.
        </Alert>
      )}

      {formError && (
        <Alert tone="error" title="Could not save post">
          {formError}
        </Alert>
      )}

      <Card
        title="Post content"
        description="Write a clear title and share your travel story, tips, or review."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={currentStatus === PostStatus.PUBLISHED ? "success" : "warning"}>
              {currentStatus === PostStatus.PUBLISHED ? "Published" : "Draft"}
            </Badge>
            {isHidden && <Badge tone="danger">Hidden by admin</Badge>}
          </div>
        }
      >
        <div className="space-y-5">
          <TextField
            label="Title"
            required
            placeholder="e.g. Three unforgettable days in Luxor"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setFieldErrors((prev) => {
                const next = { ...prev };
                delete next.title;
                return next;
              });
            }}
            error={fieldErrors.title}
          />

          <TextAreaField
            label="Story"
            required
            rows={12}
            placeholder="Share your experience, highlights, practical tips, and recommendations…"
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setFieldErrors((prev) => {
                const next = { ...prev };
                delete next.body;
                return next;
              });
            }}
            error={fieldErrors.body}
          />
        </div>
      </Card>

      {/* Tags (BLG-08) */}
      <Card
        title="Tags"
        description={`Add up to ${MAX_POST_TAGS} lowercase tags (max ${MAX_TAG_LENGTH} characters each) so travellers can discover your post.`}
      >
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <TextField
                label={`Add a tag (${tags.length}/${MAX_POST_TAGS})`}
                placeholder="e.g. egypt, budget-travel, food"
                value={tagInput}
                disabled={tags.length >= MAX_POST_TAGS}
                onChange={(e) => {
                  setTagInput(e.target.value);
                  setTagError(undefined);
                }}
                onKeyDown={handleTagKeyDown}
                error={tagError ?? fieldErrors.tags}
                hint="Press Enter or click Add tag. Saved in lowercase."
              />
            </div>
            <Button
              variant="secondary"
              disabled={tags.length >= MAX_POST_TAGS || !tagInput.trim()}
              onClick={() => addTag()}
              className="sm:mb-5"
            >
              Add tag
            </Button>
          </div>

          {tags.length > 0 && (
            <ul aria-label="Selected tags" className="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <li
                  key={tag}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700 ring-1 ring-inset ring-brand-200"
                >
                  <span>#{tag}</span>
                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    aria-label={`Remove tag ${tag}`}
                    className="rounded-full px-1 text-brand-700 hover:bg-brand-100 hover:text-brand-800"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      {/* Photos (BLG-10, GEN-08) */}
      <Card
        title={`Photos (${attachedImages.length + pendingImages.length}/${MAX_POST_IMAGES})`}
        description="Upload up to 5 JPG or PNG photos (max 5 MB each) to illustrate your post."
      >
        <div className="space-y-4">
          {imageError && (
            <Alert tone="error" title="Image error">
              {imageError}
            </Alert>
          )}

          {attachedImages.length > 0 && (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {attachedImages.map((img, index) => (
                <li
                  key={img.imageId}
                  className="relative overflow-hidden rounded-lg border border-line bg-page"
                >
                  {/* Backend-served upload via /api/uploads */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.url}
                    alt={`Attached post photo ${index + 1}`}
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <button
                    type="button"
                    disabled={removingImageId === img.imageId || imageBusy}
                    onClick={() => void handleDetachImage(img.imageId)}
                    className="absolute right-1.5 top-1.5 rounded-md bg-surface/90 px-2 py-1 text-xs font-medium text-danger-700 shadow-sm hover:bg-surface disabled:opacity-60"
                    aria-label={`Remove photo ${index + 1}`}
                  >
                    {removingImageId === img.imageId ? "Removing…" : "Remove"}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {remainingImageSlots > 0 ? (
            <ImageUpload
              key={uploadResetKey}
              type="post"
              ownerId={activePostId ?? "new-post"}
              max={remainingImageSlots}
              onChange={(imgs) => void handleImageUploadChange(imgs)}
            />
          ) : (
            <p className="text-sm text-ink-500">
              Maximum of {MAX_POST_IMAGES} photos attached. Remove a photo to upload another.
            </p>
          )}
        </div>
      </Card>

      {/* Attach Itinerary (BLG-13 bonus) */}
      <Card
        title="Attach an itinerary (optional)"
        description="Link one of your own itineraries to this blog post."
      >
        <div className="space-y-3">
          {itineraryOptions.length === 0 ? (
            <p className="text-sm text-ink-500">
              You don&apos;t have any itineraries yet. Create one in{" "}
              <ButtonLink href={routes.myItineraries} variant="ghost" size="sm" className="px-1">
                My trips
              </ButtonLink>{" "}
              to attach it here.
            </p>
          ) : (
            <>
              <SelectField
                label="Select one of your itineraries"
                placeholder="No itinerary attached"
                value={selectedItineraryId}
                onChange={(e) => setSelectedItineraryId(e.target.value)}
                options={itineraryOptions.map((it) => ({
                  value: it.id,
                  label: `${it.title} (${it.visibility} · ${it.dayCount} ${it.dayCount === 1 ? "day" : "days"})`,
                }))}
                hint="Readers only see the attached itinerary while its visibility is set to Public."
              />
              {selectedItinerary && selectedItinerary.visibility === "private" && (
                <Alert tone="warning">
                  <strong>{selectedItinerary.title}</strong> is currently private. It will stay
                  attached to your post, and readers will see it automatically once you make it
                  public in My trips.
                </Alert>
              )}
            </>
          )}
        </div>
      </Card>

      {/* Action bar */}
      <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink
            href={
              activePostId && currentStatus === PostStatus.PUBLISHED && !isHidden
                ? routes.post(activePostId)
                : routes.myPosts
            }
            variant="ghost"
          >
            Cancel
          </ButtonLink>
          {activePostId && (
            <DeletePostButton
              postId={activePostId}
              postTitle={title.trim() || "this post"}
              redirectTo={routes.myPosts}
              size="md"
              variant="danger"
            />
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            loading={submitting === PostStatus.DRAFT}
            disabled={submitting !== null || imageBusy}
            onClick={() => void handleSubmit(PostStatus.DRAFT)}
          >
            {currentStatus === PostStatus.PUBLISHED ? "Move to drafts" : "Save draft"}
          </Button>
          <Button
            variant="primary"
            loading={submitting === PostStatus.PUBLISHED}
            disabled={submitting !== null || imageBusy}
            onClick={() => void handleSubmit(PostStatus.PUBLISHED)}
          >
            {currentStatus === PostStatus.PUBLISHED ? "Save & publish" : "Publish post"}
          </Button>
        </div>
      </div>
    </div>
  );
}
