import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth/session";

/** Notifications: any logged-in account (GEN-01). Dynamic SSR. */
export default async function Layout({ children }: { children: ReactNode }) {
  await requireUser();
  return children;
}
