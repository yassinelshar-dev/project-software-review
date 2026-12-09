import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "info" | "success" | "warning" | "error";

const alertTones: Record<Tone, string> = {
  info: "border-brand-200 bg-brand-50 text-brand-800",
  success: "border-success-600/30 bg-success-50 text-success-700",
  warning: "border-warning-600/30 bg-warning-50 text-warning-700",
  error: "border-danger-600/30 bg-danger-50 text-danger-700",
};

/** A message box for a whole form or page (GEN-16). */
export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border border-l-4 px-4 py-3 text-sm",
        tone === "error" ? "animate-nudge" : "animate-rise",
        alertTones[tone],
        className,
      )}
    >
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={cn(title ? "mt-1" : undefined)}>{children}</div>}
    </div>
  );
}

/** GEN-04: what to show when a list or search has no results. */
export function EmptyState({
  title,
  description,
  action,
  icon = "🧭",
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="animate-rise flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
      <div className="grid h-16 w-16 animate-float place-items-center rounded-full bg-brand-50 text-3xl text-brand-700" aria-hidden>
        {icon}
      </div>
      <h3 className="mt-4 text-xl font-semibold text-ink-900">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-ink-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** A failed load with a way to recover (GEN-16). */
export function ErrorState({
  title = "Something went wrong",
  message,
  action,
}: {
  title?: ReactNode;
  message?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="animate-nudge flex flex-col items-center rounded-[var(--radius-card)] border border-danger-600/20 bg-danger-50 px-6 py-10 text-center">
      <div className="text-3xl" aria-hidden>
        ⚠️
      </div>
      <h3 className="mt-2 text-xl font-semibold text-danger-700">{title}</h3>
      {message && <p className="mt-1 max-w-md text-sm text-danger-700">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const badgeTones = {
  neutral: "bg-page text-ink-700 ring-line-strong",
  info: "bg-brand-50 text-brand-700 ring-brand-200",
  success: "bg-success-50 text-success-700 ring-success-600/30",
  warning: "bg-warning-50 text-warning-700 ring-warning-600/30",
  danger: "bg-danger-50 text-danger-700 ring-danger-600/30",
};

/** Small status label, e.g. booking status. */
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof badgeTones; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset transition-colors", badgeTones[tone])}>
      {children}
    </span>
  );
}
