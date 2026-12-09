import { requireRole } from "@/lib/auth/session";
import { UserRole } from "@/lib/api/types";

// Server-side check: only a logged-in traveller may book (the backend enforces it too).
export default async function BookFlightLayout({ children }: { children: React.ReactNode }) {
  await requireRole(UserRole.USER);
  return <>{children}</>;
}