"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ImageUpload, type UploadedImage } from "@/components/shared/image-upload";
import { Button, Card, SelectField, TextAreaField, TextField, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import type { HotelProfile } from "@/lib/hotel-moderator";

const MAX_PHOTOS = 5; // GEN-08

/** HTL-01 profile and GEN-08 photos (up to 5, JPG/PNG, 5 MB each). */
export function ProfileForm({ hotel }: { hotel: HotelProfile }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(hotel.name);
  const [address, setAddress] = useState(hotel.address);
  const [description, setDescription] = useState(hotel.description ?? "");
  const [starClass, setStarClass] = useState(String(hotel.starClass));
  const [amenities, setAmenities] = useState((hotel.amenities ?? []).join(", "));
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<UploadedImage[]>([]);
  // Remounts the uploader after a save so its thumbnails are cleared.
  const [uploadKey, setUploadKey] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const kept = hotel.photos.filter((p) => !removed.includes(p));
  const toggle = (url: string) => setRemoved((all) => (all.includes(url) ? all.filter((u) => u !== url) : [...all, url]));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    try {
      await apiFetch(`/hotels/${hotel._id}`, {
        method: "PATCH",
        body: {
          name: name.trim(),
          address: address.trim(),
          description: description.trim(),
          starClass: Number(starClass),
          amenities: amenities
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean),
          ...(added.length ? { addPhotoAssetIds: added.map((a) => a.id) } : {}),
          ...(removed.length ? { removePhotoUrls: removed } : {}),
        },
      });
      toast.success("Hotel profile saved.");
      setRemoved([]);
      setAdded([]);
      setUploadKey((k) => k + 1);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) setFieldErrors(err.fieldErrors);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-5">
      <form onSubmit={(e) => void save(e)} className="space-y-4">
        <TextField label="Hotel name" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} error={fieldErrors.name} required />
        <TextField label="Address" value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} error={fieldErrors.address} required />
        <SelectField
          label="Star class"
          value={starClass}
          onChange={(e) => setStarClass(e.target.value)}
          options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} star${n === 1 ? "" : "s"}` }))}
          error={fieldErrors.starClass}
        />
        <TextAreaField
          label="Description"
          value={description}
          maxLength={5000}
          onChange={(e) => setDescription(e.target.value)}
          error={fieldErrors.description}
        />
        <TextField
          label="Amenities"
          hint="Separate with commas, e.g. Wi-Fi, Pool, Parking"
          value={amenities}
          onChange={(e) => setAmenities(e.target.value)}
          error={fieldErrors.amenities}
        />

        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-ink-900">
            Photos ({kept.length + added.length} of {MAX_PHOTOS})
          </legend>
          {hotel.photos.length > 0 && (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {hotel.photos.map((url) => {
                const isRemoved = removed.includes(url);
                return (
                  <li key={url} className="space-y-1">
                    {/* eslint-disable-next-line @next/next/no-img-element -- uploaded photos come from the backend's /uploads host */}
                    <img src={url} alt="" className={`aspect-square w-full rounded-lg object-cover ${isRemoved ? "opacity-40" : ""}`} />
                    <Button type="button" variant="ghost" size="sm" onClick={() => toggle(url)}>
                      {isRemoved ? "Keep" : "Remove"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          {kept.length < MAX_PHOTOS && (
            <ImageUpload key={uploadKey} type="hotel" ownerId={hotel._id} max={MAX_PHOTOS - kept.length} onChange={setAdded} />
          )}
        </fieldset>

        <Button type="submit" loading={saving}>
          Save profile
        </Button>
      </form>
    </Card>
  );
}
