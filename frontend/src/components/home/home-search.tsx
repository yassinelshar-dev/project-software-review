"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FlightSearchForm } from "@/components/flights/flight-search-form";
import { HotelSearchForm } from "@/components/hotels/hotel-search-form";
import { Alert } from "@/components/ui";
import { cn } from "@/lib/cn";
import { flightEntrySearch, hotelEntrySearch, initialFlightSearch, initialHotelSearch, searchFormParams } from "@/lib/home-search";

type SearchKind = "flights" | "hotels";

/** Public search entry only: existing results pages own SSR/API calls and availability. */
export function HomeSearch() {
  const router = useRouter();
  const id = useId();
  const [active, setActive] = useState<SearchKind>("flights");
  const [errors, setErrors] = useState<Record<SearchKind, Record<string, string>>>({ flights: {}, hotels: {} });
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const tabs = useRef<Record<SearchKind, HTMLButtonElement | null>>({ flights: null, hotels: null });

  // Release the synchronous guard after navigation settles, including browser Back recovery.
  useEffect(() => { if (!pending) submitting.current = false; }, [pending]);

  function submit(event: FormEvent<HTMLFormElement>, kind: SearchKind) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const params = searchFormParams(new FormData(form));
    const result = kind === "flights" ? flightEntrySearch(params) : hotelEntrySearch(params);
    setErrors((current) => ({ ...current, [kind]: result.errors }));
    if (!result.href) {
      // GEN-02: inline errors use the shared fields; focus the first invalid visible control.
      for (const key of Object.keys(result.errors)) {
        const field = form.elements.namedItem(key);
        if (field instanceof HTMLElement && field.getAttribute("type") !== "hidden") { field.focus(); break; }
      }
      return;
    }
    submitting.current = true;
    startTransition(() => router.push(result.href!));
  }

  return <section aria-labelledby={`${id}-title`} className="space-y-4" aria-busy={pending}>
    <div className="flex flex-wrap items-center justify-between gap-3">
    <h2 id={`${id}-title`} className="text-2xl text-ink-900">Start your search</h2>
    <div role="tablist" aria-label="Travel search" className="relative grid grid-cols-2 rounded-xl bg-page p-1 ring-1 ring-line" onKeyDown={(event) => {
      if (pending || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "flights" : event.key === "End" ? "hotels" : active === "flights" ? "hotels" : "flights";
      setActive(next); tabs.current[next]?.focus();
    }}>
      {/* The highlight slides under the chosen tab. */}
      <span aria-hidden className={cn("absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-brand-600 shadow-sm transition-transform duration-300 ease-[var(--ease-spring)]", active === "hotels" && "translate-x-full")} />
      {(["flights", "hotels"] as const).map((kind) => <button key={kind} type="button" role="tab" id={`${id}-${kind}-tab`} aria-controls={`${id}-${kind}-panel`} aria-selected={active === kind} tabIndex={active === kind ? 0 : -1} className={cn("relative z-10 inline-flex h-10 min-w-28 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-[color,transform] duration-300 active:scale-[0.97] disabled:opacity-60", active === kind ? "text-white" : "text-ink-700 hover:text-ink-900")} disabled={pending} ref={(element) => { tabs.current[kind] = element; }} onClick={() => setActive(kind)}>
        <span aria-hidden>{kind === "flights" ? "✈" : "⌂"}</span>{kind === "flights" ? "Flights" : "Hotels"}
      </button>)}
    </div>
    </div>
    {/* Keep both panels mounted: switching tabs preserves independent native form drafts. */}
    <div role="tabpanel" id={`${id}-flights-panel`} aria-labelledby={`${id}-flights-tab`} hidden={active !== "flights"} className="animate-page-in">
      {!!Object.keys(errors.flights).length && <div className="mb-4"><Alert tone="error" title="Check your flight search">Correct the highlighted fields and search again.{errors.flights.currency && <p>{errors.flights.currency}</p>}</Alert></div>}
      <FlightSearchForm values={initialFlightSearch} errors={errors.flights} compact submitting={pending} onSubmit={(event) => submit(event, "flights")} />
    </div>
    <div role="tabpanel" id={`${id}-hotels-panel`} aria-labelledby={`${id}-hotels-tab`} hidden={active !== "hotels"} className="animate-page-in">
      {!!Object.keys(errors.hotels).length && <div className="mb-4"><Alert tone="error" title="Check your hotel search">Correct the highlighted fields and search again.{errors.hotels.currency && <p>{errors.hotels.currency}</p>}</Alert></div>}
      {/* No build-time date minimum on static home: the parser checks fresh UTC today at submission. */}
      <HotelSearchForm values={initialHotelSearch} errors={errors.hotels} today="" compact submitting={pending} onSubmit={(event) => submit(event, "hotels")} />
    </div>
  </section>;
}
