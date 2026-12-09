"use client";

/**
 * <ImageUpload type ownerId max onChange /> (team contract, GEN-08, Mohamed Hashad).
 *
 * Uploads each chosen file to POST /api/uploads and reports the stored images
 * through onChange([{ id, url }]). Your page then attaches them with its own
 * endpoint, passing the ids, for example:
 *   hotel photos   PATCH /api/hotels/:id           { addPhotoAssetIds: ids }
 *   airline logo   PATCH /api/airlines/:id         { logoAssetId: id }
 *   activity/post  the activity / post image endpoint with the image id
 * Show stored images with their `url` (served by the backend through /api).
 *
 * GEN-08 limits are checked here for quick feedback and again by the backend:
 * JPG or PNG only, up to 5 MB each, at most `max` images.
 */
import { useId, useRef, useState } from "react";
import { ApiError } from "@/lib/api/error";
import { apiFetch } from "@/lib/api/client";
import { cn } from "@/lib/cn";

export interface UploadedImage {
  id: string;
  url: string;
}

export interface ImageUploadProps {
  /** What the images belong to, e.g. "hotel", "airline", "activity", "post". */
  type: string;
  /** The entity the images are for (used by your page when it attaches them). */
  ownerId: string;
  max?: number;
  onChange: (images: UploadedImage[]) => void;
}

const MAX_BYTES = 5 * 1024 * 1024; // GEN-08
const ACCEPT = ["image/jpeg", "image/png"]; // GEN-08

export function ImageUpload({ type, max = 1, onChange }: ImageUploadProps) {
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = useId();
  const full = images.length >= max;

  function update(next: UploadedImage[]) {
    setImages(next);
    onChange(next);
  }

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    const files = Array.from(list);
    const room = max - images.length;
    const problems: string[] = [];
    if (files.length > room) problems.push(`You can add ${room} more image${room === 1 ? "" : "s"} (maximum ${max}).`);
    const ok = files.slice(0, Math.max(room, 0)).filter((f) => {
      if (!ACCEPT.includes(f.type)) {
        problems.push(`${f.name}: only JPG or PNG images are allowed.`);
        return false;
      }
      if (f.size > MAX_BYTES) {
        problems.push(`${f.name}: images must be 5 MB or smaller.`);
        return false;
      }
      return true;
    });

    let next = images;
    setUploading(ok.length);
    for (const file of ok) {
      const body = new FormData();
      body.append("file", file);
      try {
        const res = await apiFetch<UploadedImage>("/uploads", { method: "POST", body });
        next = [...next, { id: res.id, url: res.url }];
        update(next);
      } catch (e) {
        problems.push(`${file.name}: ${e instanceof ApiError ? e.message : "upload failed, please try again."}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (problems.length) setError(problems.join(" "));
    if (input.current) input.current.value = "";
  }

  return (
    <div>
      {images.length > 0 && (
        <ul className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((img, i) => (
            <li key={img.id} className="relative overflow-hidden rounded-lg border border-line bg-page">
              {/* Backend-served upload; next/image would need the backend as an image host. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt={`Uploaded ${type} image ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  update(images.filter((x) => x.id !== img.id));
                }}
                className="absolute right-1.5 top-1.5 rounded-md bg-surface/90 px-2 py-1 text-xs font-medium text-danger-700 shadow-sm hover:bg-surface"
                aria-label={`Remove image ${i + 1}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <label
        htmlFor={inputId}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-700 hover:border-brand-600 hover:bg-brand-50",
          (full || uploading > 0) && "cursor-not-allowed opacity-60 hover:border-line-strong hover:bg-transparent",
        )}
      >
        <span className="font-medium text-brand-700">
          {uploading > 0 ? `Uploading ${uploading}…` : full ? "Maximum reached" : max > 1 ? "Choose images" : "Choose an image"}
        </span>
        <span className="mt-1 text-xs text-ink-500">
          JPG or PNG, up to 5 MB each · {images.length}/{max}
        </span>
      </label>
      <input
        ref={input}
        id={inputId}
        type="file"
        accept={ACCEPT.join(",")}
        multiple={max > 1}
        disabled={full || uploading > 0}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => void onFiles(e.target.files)}
        className="sr-only"
      />
      {error && (
        <p id={errorId} role="alert" className="mt-2 text-sm text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
}
