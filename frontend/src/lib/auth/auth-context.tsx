"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiFetch } from "../api/client";
import { ApiError } from "../api/error";
import type { User } from "../api/types";
import { hardNavigate } from "@/lib/navigation";

type Status = "loading" | "authenticated" | "guest";

interface AuthState {
  user: User | null;
  status: Status;
  /** Re-reads GET /api/auth/me, e.g. after editing the profile. */
  reload: () => Promise<void>;
  /** POST /api/auth/logout, then a full reload to the home page (ACC-06 logout). */
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/**
 * Who is logged in, for Client Components (header, buttons that depend on the
 * role). Server Components should call getCurrentUser()/requireRole() from
 * "@/lib/auth/session" instead.
 *   const { user, status } = useAuth();
 */
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider> (it is in the root layout)");
  return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  const reload = useCallback(async () => {
    try {
      // A guest on a public page is normal: no redirect to the login page.
      const me = await apiFetch<User>("/auth/me", { redirectOnSessionEnd: false });
      setUser(me);
      setStatus("authenticated");
    } catch (e) {
      // 401/403: not logged in. Anything else (backend unreachable): show the
      // page as a guest rather than a spinner forever.
      if (!(e instanceof ApiError)) console.error(e);
      setUser(null);
      setStatus("guest");
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST", redirectOnSessionEnd: false });
    } finally {
      hardNavigate("/");
    }
  }, []);

  useEffect(() => {
    // Reading the session is an external sync: this is the intended use of an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  const value = useMemo(() => ({ user, status, reload, logout }), [user, status, reload, logout]);
  return <AuthContext value={value}>{children}</AuthContext>;
}
