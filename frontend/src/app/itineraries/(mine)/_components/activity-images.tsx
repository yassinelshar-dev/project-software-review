"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ImageUpload,
  type UploadedImage,
} from "@/components/shared/image-upload";
import { Alert, Button, EmptyState, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
import { DeleteButton } from "./delete-button";
import type { Activity } from "./types";

export function ActivityImages({ activity }: { activity: Activity }) {
  const [uploads, setUploads] = useState<UploadedImage[]>([]);
  const [attached, setAttached] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();
  const toast = useToast();
  const remaining = 5 - activity.images.length; // ITN-12/GEN-08
  return (
    <div className="space-y-3">
      <h4 className="font-medium text-ink-900">Activity images</h4>
      {activity.images.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {activity.images.map((image, index) => (
            <div key={image.imageId} className="space-y-2">
              {/* The upload URL is served by the existing API rewrite. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.url}
                alt={`${activity.name}, image ${index + 1}`}
                className="aspect-video w-full rounded-lg object-cover"
              />
              <DeleteButton
                path={`/activities/${activity.id}/images/${image.imageId}`}
                label="Remove image"
                description="Remove this image from the activity?"
              />
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="No activity images" />
      )}
      {error && <Alert tone="error">{error}</Alert>}
      {remaining > 0 && (
        <fieldset disabled={busy || pending} className="space-y-3">
          <ImageUpload
            key={activity.images.map((image) => image.imageId).join()}
            type="activity"
            ownerId={activity.id}
            max={remaining}
            onChange={setUploads}
          />
          <Button
            disabled={!uploads.some((u) => !attached.includes(u.id))}
            loading={busy || pending}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                for (const image of uploads.filter(
                  (u) => !attached.includes(u.id),
                )) {
                  await apiFetch(`/activities/${activity.id}/images`, {
                    method: "POST",
                    body: { imageId: image.id },
                  });
                  setAttached((ids) => [...ids, image.id]);
                }
                toast.success("Images attached.");
              } catch (e) {
                setError(
                  e instanceof ApiError
                    ? e.message
                    : "Could not attach the image. Please try again.",
                );
              } finally {
                setBusy(false);
                startTransition(() => router.refresh());
              }
            }}
          >
            Attach uploaded images
          </Button>
        </fieldset>
      )}
    </div>
  );
}
