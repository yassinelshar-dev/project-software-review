import type { ReactNode } from "react";
import { UserRole } from "@/lib/api/types";
import { requireRole } from "@/lib/auth/session";

/** BLG-01: Creating a blog post requires a logged-in traveller (UserRole.USER). */
export default async function NewPostLayout({ children }: { children: ReactNode }) {
  await requireRole(UserRole.USER);
  return children;
}
