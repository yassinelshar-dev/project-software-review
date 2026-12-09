import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Page width and side padding; every page body sits inside one (GEN-14). */
export function Container({ children, className, size = "lg" }: { children: ReactNode; className?: string; size?: "sm" | "md" | "lg" }) {
  const width = { sm: "max-w-md", md: "max-w-3xl", lg: "max-w-6xl" }[size];
  return <div className={cn("mx-auto w-full px-4 sm:px-6", width, className)}>{children}</div>;
}

/** Title row at the top of a page, with optional actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="animate-title text-3xl text-ink-900 sm:text-4xl">{title}</h1>
        {description && (
          <p className="mt-2 max-w-2xl animate-fade text-base text-ink-500 [animation-delay:160ms]">{description}</p>
        )}
      </div>
      {actions && <div className="flex animate-fade flex-wrap gap-2 [animation-delay:220ms]">{actions}</div>}
    </div>
  );
}

/** White box with a border, the basic building block of every page. */
export function Card({
  children,
  className,
  title,
  description,
  actions,
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className={cn("rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-sm sm:p-6", className)}>
      {(title || actions) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-lg font-semibold text-ink-900">{title}</h2>}
            {description && <p className="mt-1 text-sm text-ink-500">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
