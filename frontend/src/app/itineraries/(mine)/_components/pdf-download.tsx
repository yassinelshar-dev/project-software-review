"use client";
import { useState } from "react";
import { Alert, Button, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";

export function PdfDownload({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();
  return (
    <div className="space-y-2">
      {error && <Alert tone="error">{error}</Alert>}
      <Button
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            // ITN-28: use the shared client's raw response to retain download error/session handling.
            const response = await apiFetch<Response>(
              `/itineraries/${id}/pdf`,
              { raw: true },
            );
            const url = URL.createObjectURL(await response.blob());
            const link = document.createElement("a");
            link.href = url;
            link.download = `itinerary-${id}.pdf`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast.success("PDF downloaded.");
          } catch (e) {
            setError(
              e instanceof ApiError
                ? e.message
                : "Could not download the PDF. Please try again.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        Download PDF
      </Button>
    </div>
  );
}
