"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FlightSearchForm } from "@/components/flights/flight-search-form";
import { HotelSearchForm } from "@/components/hotels/hotel-search-form";
import { Alert, Button } from "@/components/ui";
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
    <h2 id={`${id}-title`} className="text-xl font-semibold text-ink-900">Start your search</h2>
    <div role="tablist" aria-label="Travel search" className="flex flex-wrap gap-2" onKeyDown={(event) => {
      if (pending || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "flights" : event.key === "End" ? "hotels" : active === "flights" ? "hotels" : "flights";
      setActive(next); tabs.current[next]?.focus();
    }}>
      {(["flights", "hotels"] as const).map((kind) => <Button key={kind} role="tab" id={`${id}-${kind}-tab`} aria-controls={`${id}-${kind}-panel`} aria-selected={active === kind} tabIndex={active === kind ? 0 : -1} variant={active === kind ? "primary" : "secondary"} disabled={pending} ref={(element) => { tabs.current[kind] = element; }} onClick={() => setActive(kind)}>
        {kind === "flights" ? "Flights" : "Hotels"}
      </Button>)}
    </div>
    {/* Keep both panels mounted: switching tabs preserves independent native form drafts. */}
    <div role="tabpanel" id={`${id}-flights-panel`} aria-labelledby={`${id}-flights-tab`} hidden={active !== "flights"}>
      {!!Object.keys(errors.flights).length && <div className="mb-4"><Alert tone="error" title="Check your flight search">Correct the highlighted fields and search again.{errors.flights.currency && <p>{errors.flights.currency}</p>}</Alert></div>}
      <FlightSearchForm values={initialFlightSearch} errors={errors.flights} compact submitting={pending} onSubmit={(event) => submit(event, "flights")} />
    </div>
    <div role="tabpanel" id={`${id}-hotels-panel`} aria-labelledby={`${id}-hotels-tab`} hidden={active !== "hotels"}>
      {!!Object.keys(errors.hotels).length && <div className="mb-4"><Alert tone="error" title="Check your hotel search">Correct the highlighted fields and search again.{errors.hotels.currency && <p>{errors.hotels.currency}</p>}</Alert></div>}
      {/* No build-time date minimum on static home: the parser checks fresh UTC today at submission. */}
      <HotelSearchForm values={initialHotelSearch} errors={errors.hotels} today="" compact submitting={pending} onSubmit={(event) => submit(event, "hotels")} />
    </div>
  </section>;
}
