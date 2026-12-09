import type { ReactNode } from "react";
import { UserRole } from "@/lib/api/types";
import { requireRole } from "@/lib/auth/session";

/** Admin area: administrators only. Dynamic SSR: checks the role on every request. */
export default async function Layout({ children }: { children: ReactNode }) {
  await requireRole(UserRole.ADMIN);
  return children;
}
