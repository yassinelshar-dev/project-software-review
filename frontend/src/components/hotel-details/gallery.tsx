"use client";

import Image from "next/image";
import { useState } from "react";

/** HTL-02: backend URLs only; missing and failed images both have an accessible fallback. */
export function HotelGallery({ photos, name }: { photos: string[]; name: string }) {
  const [failed, setFailed] = useState<string[]>([]);
  const visible = photos.filter((url) => url && !failed.includes(url));
  if (!visible.length) return <p className="rounded-lg bg-page p-8 text-center text-ink-500">No photos available</p>;
  return <div className="grid gap-3 sm:grid-cols-2">
    {visible.map((url, index) => <a key={`${url}:${index}`} href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name} photo ${index + 1}`}>
      <Image unoptimized src={url} alt={`${name}, photo ${index + 1}`} width={800} height={500} className="aspect-[8/5] w-full rounded-lg object-cover" onError={() => setFailed((items) => [...items, url])} />
    </a>)}
  </div>;
}
