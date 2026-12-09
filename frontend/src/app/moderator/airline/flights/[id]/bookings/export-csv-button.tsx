"use client";

import { useState } from "react";
import { Button, useToast } from "@/components/ui";
import { errorMessage } from "@/lib/api/error";
import { downloadFile } from "@/lib/flights/download";

// Client Component: a download needs the browser.
export function ExportCsvButton({ flightId }: { flightId: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await downloadFile(`/flights/${flightId}/passengers/export`, `passengers-${flightId}.csv`);
      toast.success("Passenger list downloaded");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="secondary" onClick={run} loading={busy}>
      Export passengers (CSV)
    </Button>
  );
}