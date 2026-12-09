"use client";

import { useState } from "react";

/** GEN-08: use the provider asset as supplied, with a fallback for absent/broken images. */
export function AirlineLogo({ url, name, code }: { url?: string | null; name: string; code: string }) {
  const [failed, setFailed] = useState(false);
  const safe = url && (/^https?:\/\//i.test(url) || (url.startsWith("/") && !url.startsWith("//") && !url.includes("\\")));
  return safe && !failed ? (
    // Provider uploads may use external hosts; next/image's configured hosts are not a catalogue contract.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={`${name} logo`} width={64} height={64} className="h-16 w-16 rounded-lg border border-line object-contain p-1"
      ref={(image) => { if (image?.complete && image.naturalWidth === 0) setFailed(true); }}
      onError={() => setFailed(true)} />
  ) : <span aria-label={`${name}: logo unavailable`} className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-brand-50 font-semibold text-brand-700">{code}</span>;
}
