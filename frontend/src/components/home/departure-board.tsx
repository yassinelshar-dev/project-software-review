"use client";

import { useEffect, useRef, useState } from "react";
import reference from "@/app/itineraries/(mine)/_components/reference-data.json";

/*
 * Home hero: a split-flap departure board. Each cell turns through the letters
 * in order until it reaches its target, like the real boards. It is decoration
 * (aria-hidden). The destinations are the project's official airport list
 * (GEN-12 snapshot), so it never shows a place we can't search.
 */

const FLAPS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const CITY_WIDTH = 9;
const ROWS = 4;

const cityName = new Map(reference.Cities.map((c) => [c.city_id, c.name]));
const destinations = reference.Airports.map((a) => ({
  code: a.iata_code.toUpperCase(),
  city: (cityName.get(a.city_id) ?? a.city_id).toUpperCase().slice(0, CITY_WIDTH).padEnd(CITY_WIDTH, " "),
  country: a.country_code.toUpperCase(),
}));

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** One row of flaps that animates towards `target`. */
function FlapRow({ target }: { target: string }) {
  const [shown, setShown] = useState(target);
  const [turning, setTurning] = useState<boolean[]>([]);
  const shownRef = useRef(target);

  useEffect(() => {
    const reduce = prefersReducedMotion();
    const step = () => {
      const current = shownRef.current;
      const next = reduce
        ? target
        : current
            .split("")
            .map((ch, i) => {
              const goal = target[i] ?? " ";
              return ch === goal ? ch : FLAPS[(FLAPS.indexOf(ch) + 1) % FLAPS.length];
            })
            .join("");
      shownRef.current = next;
      setShown(next);
      setTurning(next.split("").map((ch, i) => ch !== current[i]));
      if (next === target) window.clearInterval(timer);
    };
    const timer = window.setInterval(step, reduce ? 0 : 45);
    return () => window.clearInterval(timer);
  }, [target]);

  return (
    <span className="flex gap-[0.12em]">
      {shown.split("").map((ch, i) => (
        <span key={i} className="flap" data-flipping={turning[i] ? "true" : "false"}>
          <span>{ch === " " ? "\u00a0" : ch}</span>
        </span>
      ))}
    </span>
  );
}

function CairoClock() {
  const [time, setTime] = useState<string | null>(null);
  useEffect(() => {
    const tick = () =>
      setTime(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit" }).format(new Date()));
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 15_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);
  return <span className="tabular-nums">{time ?? "--:--"}</span>;
}

export function DepartureBoard() {
  // Start on the first destinations so server and client render the same board.
  const [slots, setSlots] = useState<number[]>(() => Array.from({ length: ROWS }, (_, i) => i % destinations.length));
  const nextRow = useRef(0);
  const nextDestination = useRef(ROWS % destinations.length);

  useEffect(() => {
    if (prefersReducedMotion() || destinations.length <= ROWS) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setSlots((current) => {
        // Pick the next destination that isn't already on the board.
        let pick = nextDestination.current;
        while (current.includes(pick)) pick = (pick + 1) % destinations.length;
        nextDestination.current = (pick + 1) % destinations.length;
        const row = nextRow.current;
        nextRow.current = (row + 1) % ROWS;
        return current.map((s, i) => (i === row ? pick : s));
      });
    }, 2600);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      aria-hidden
      className="w-full max-w-md rounded-2xl border border-tarmac-700 bg-tarmac-800 p-4 shadow-[0_30px_60px_-30px_rgb(0_0_0/0.8)] sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between font-display text-sm font-semibold text-signal-300">
        <span className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-signal-400" />
          </span>
          Departures from here
        </span>
        <span className="text-ink-400">
          Cairo <CairoClock />
        </span>
      </div>
      <div className="space-y-[0.3em] text-[clamp(13px,4vw,21px)]">
        {slots.map((slot, row) => {
          const d = destinations[slot];
          return (
            <div key={row} className="flex items-center justify-between gap-[0.6em]">
              <FlapRow target={`${d.code} ${d.city}`} />
              <FlapRow target={d.country} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
