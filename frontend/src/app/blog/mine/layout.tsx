import type { ReactNode } from "react";
import { UserRole } from "@/lib/api/types";
import { requireRole } from "@/lib/auth/session";

/** BLG-03: My Posts is only for logged-in travellers (UserRole.USER). */
export default async function MyPostsLayout({ children }: { children: ReactNode }) {
  await requireRole(UserRole.USER);
  return children;
}
