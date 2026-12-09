import { cn } from "@/lib/cn";

export function Spinner({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const s = { sm: "h-4 w-4 border-2", md: "h-6 w-6 border-2", lg: "h-10 w-10 border-[3px]" }[size];
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn("inline-block animate-spin rounded-full border-current border-r-transparent", s, className)}
    />
  );
}

/** Centered loader for whole sections (GEN-16): a plane flying a dashed route. */
export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex animate-fade flex-col items-center justify-center gap-4 py-16 text-ink-500">
      <svg viewBox="0 0 120 52" className="h-14 w-32 overflow-visible" aria-hidden>
        <path d="M 6 46 Q 60 -6 114 46" fill="none" stroke="var(--color-brand-300)" strokeWidth="2" strokeLinecap="round" className="route-path" />
        <circle cx="6" cy="46" r="3.5" fill="var(--color-brand-600)" />
        <circle cx="114" cy="46" r="3.5" fill="var(--color-signal-400)" stroke="var(--color-ink-900)" strokeWidth="1" />
        <g className="route-plane">
          {/* Nose points along +x so offset-rotate: auto follows the route. */}
          <path d="M8 0 L-6 -6 L-3 0 L-6 6 Z" fill="var(--color-brand-700)" />
        </g>
      </svg>
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}
