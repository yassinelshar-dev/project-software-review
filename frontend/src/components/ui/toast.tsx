"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type ToastTone = "success" | "error" | "info";
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
  /** How long it stays, in ms (drives the countdown bar). */
  duration: number;
  /** True while it plays its exit animation. */
  leaving?: boolean;
}

const EXIT_MS = 220;
interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/**
 * GEN-16 success/error feedback after an action:
 *   const toast = useToast();
 *   toast.success("Profile saved"); toast.error(errorMessage(e));
 */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider> (it is in the root layout)");
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((all) => all.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setItems((all) => all.filter((t) => t.id !== id)), EXIT_MS);
  }, []);
  const push = useCallback(
    (tone: ToastTone, message: string) => {
      const id = Date.now() + Math.random();
      const duration = tone === "error" ? 7000 : 4000;
      setItems((all) => [...all.slice(-3), { id, tone, message, duration }]);
      setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );
  const api = useMemo<ToastApi>(
    () => ({
      success: (m) => push("success", m),
      error: (m) => push("error", m),
      info: (m) => push("info", m),
    }),
    [push],
  );

  return (
    <ToastContext value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-4 sm:items-end"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={cn(
              "toast pointer-events-auto relative flex w-full max-w-sm items-start gap-3 overflow-hidden rounded-lg border px-4 py-3 text-sm font-medium shadow-[0_14px_34px_-14px_rgb(20_27_41/0.45)]",
              t.leaving && "toast-leaving",
              t.tone === "success" && "border-success-600/30 bg-success-50 text-success-700",
              t.tone === "error" && "border-danger-600/30 bg-danger-50 text-danger-700",
              t.tone === "info" && "border-brand-200 bg-surface text-ink-900",
            )}
          >
            <span className="flex-1">{t.message}</span>
            <button
              type="button"
              aria-label="Dismiss"
              className="rounded opacity-60 transition-[opacity,transform] hover:rotate-90 hover:opacity-100"
              onClick={() => dismiss(t.id)}
            >
              ✕
            </button>
            {/* Countdown: shows how long until it closes by itself. */}
            <span
              aria-hidden
              className="toast-timer absolute inset-x-0 bottom-0 h-0.5 origin-left bg-current opacity-40"
              style={{ animationDuration: `${t.duration}ms` }}
            />
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
