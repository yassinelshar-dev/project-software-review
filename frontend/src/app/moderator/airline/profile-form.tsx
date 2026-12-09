"use client";

import { useId, useRef, useState } from "react";
import { Alert, Button, Card, TextField } from "@/components/ui";
import type { UploadedImage } from "@/components/shared/image-upload";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";
import { logoFileError, profileChanges, type ManagedAirline } from "@/lib/airline-moderator";
import { SaveFeedback, useAirlineSave } from "./use-airline-save";

function LogoPreview({ url, label }: { url: string | null; label: string }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) return <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-dashed border-line-strong bg-page p-2 text-center text-xs text-ink-500">{broken ? "Logo unavailable" : "No logo"}</div>;
  // Backend-served upload URLs, matching the shared ImageUpload convention.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={label} onError={() => setBroken(true)}
    ref={(element) => { if (element?.complete && element.naturalWidth === 0) setBroken(true); }}
    className="h-24 w-24 rounded-lg border border-line object-contain" />;
}

export function ProfileForm({ initial, onSaved }: { initial: ManagedAirline; onSaved: (airline: ManagedAirline) => void }) {
  const [saved, setSaved] = useState(initial);
  const [name, setName] = useState(initial.name);
  const [code, setCode] = useState(initial.code);
  const [replacement, setReplacement] = useState<UploadedImage | null>(null);
  const [uploading, setUploading] = useState(false);
  const uploadBusy = useRef(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadId = useId();
  const uploadErrorId = useId();
  const state = useAirlineSave(initial._id, "Airline profile", (airline) => {
    setSaved(airline);
    setName(airline.name);
    setCode(airline.code);
    setReplacement(null);
    setUploadError(null);
    onSaved(airline);
  });

  async function upload(file: File | undefined) {
    if (!file || uploadBusy.current || state.locked) return;
    const invalid = logoFileError(file);
    setUploadError(invalid);
    if (invalid) return;
    uploadBusy.current = true;
    setUploading(true);
    const body = new FormData();
    body.append("file", file);
    try {
      const asset = await apiFetch<UploadedImage>("/uploads", { method: "POST", body });
      setReplacement({ id: asset.id, url: asset.url });
    } catch (e) { setUploadError(errorMessage(e)); }
    finally { uploadBusy.current = false; setUploading(false); }
  }

  const changes = profileChanges(saved, name, code, replacement?.id);
  return (
    <div id="airline-profile" className="scroll-mt-6">
      <Card title="Airline profile" description="Update the airline name, code and logo.">
        <form aria-label="Airline profile" noValidate className="space-y-4" onSubmit={(e) => {
          e.preventDefault();
          if (uploadBusy.current || !Object.keys(changes.body).length) return;
          void state.save(`/airlines/${initial._id}`, "PATCH", changes.body, changes.errors);
        }}>
          <fieldset disabled={state.locked} className="min-w-0 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Airline name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} error={state.errors.name} />
              <TextField label="Airline code" required value={code} onChange={(e) => setCode(e.target.value)} error={state.errors.code} hint="Saved in uppercase. Codes must be unique." />
            </div>
            <div className="space-y-3">
              <p className="text-sm font-medium text-ink-700">Current logo</p>
              <LogoPreview key={saved.logoUrl} url={saved.logoUrl} label={`${saved.name} current logo`} />
              {replacement && <div className="space-y-2">
                <p className="text-sm text-ink-700">Replacement uploaded. Save the profile to use it.</p>
                <LogoPreview key={replacement.url} url={replacement.url} label="Uploaded replacement logo" />
              </div>}
              {/* Shared uploader has no pending callback; scoped control uses the same multipart/asset contract. */}
              <label htmlFor={uploadId} className="block text-sm font-medium text-ink-700">Replace logo (JPG or PNG, up to 5 MB)</label>
              <input id={uploadId} type="file" accept="image/jpeg,image/png" disabled={uploading || !!replacement || state.locked}
                aria-invalid={!!uploadError || undefined} aria-describedby={uploadError ? uploadErrorId : undefined}
                className="block w-full min-w-0 rounded-lg border border-line-strong p-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-brand-700 disabled:opacity-60"
                onChange={(e) => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ""; void upload(file); }} />
              {uploading && <p role="status" className="text-sm text-ink-500">Uploading logo...</p>}
              {uploadError && <p id={uploadErrorId} role="alert" className="text-sm text-danger-700">{uploadError}</p>}
              {state.errors.logoAssetId && <Alert tone="error">{state.errors.logoAssetId}</Alert>}
              {replacement && <p className="text-xs text-ink-500">If saving fails, retry Save profile with this uploaded image. Uploading alone does not change the displayed airline logo.</p>}
            </div>
          </fieldset>
          <SaveFeedback state={state} />
          {state.error && replacement && !state.needsRefresh && <Alert tone="warning">The profile save was not confirmed. The image may already be attached. Keep this page open and retry Save profile with the same upload; do not upload it again.</Alert>}
          <Button type="submit" loading={state.pending} disabled={state.locked || uploading || !Object.keys(changes.body).length}>Save profile</Button>
        </form>
      </Card>
    </div>
  );
}
