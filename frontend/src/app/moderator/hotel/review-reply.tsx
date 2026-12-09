"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, TextAreaField, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";

/** HTL-26: the hotel's public reply to a review (one per review, up to 1000 characters). */
export function ReviewReply({ reviewId, reply }: { reviewId: string; reply: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  if (reply) {
    return (
      <div className="mt-3 rounded-lg bg-page p-3 text-sm">
        <p className="font-medium text-ink-900">Your reply</p>
        <p className="mt-1 whitespace-pre-line text-ink-800">{reply}</p>
      </div>
    );
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/reviews/${reviewId}/reply`, { method: "POST", body: { body: body.trim() } });
      toast.success("Your reply was posted.");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void send(e)} className="mt-3 space-y-2">
      <TextAreaField label="Reply to this review" rows={3} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} required />
      <Button type="submit" size="sm" loading={saving} disabled={!body.trim()}>
        Post reply
      </Button>
    </form>
  );
}
