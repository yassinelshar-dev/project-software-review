import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { Alert } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { routes } from "@/lib/routes";
import { ForcedChange } from "./forced-change";

export const metadata: Metadata = { title: "Set a new password" };

/**
 * ACC-07a / ACC-13: after an admin reset or for a new moderator, the
 * temporary password must be replaced before anything else. Dynamic SSR.
 */
export default async function ChangePasswordPage() {
  const user = await requireUser();
  if (!user.mustChangePassword) redirect(routes.accountSecurity);
  return (
    <div className="flex justify-center px-4 py-10 sm:py-16">
      <div className="w-full max-w-md">
        <AuthCard title="Set a new password" subtitle={`Signed in as ${user.email}`}>
          <div className="space-y-5">
            <Alert tone="warning">
              You signed in with a temporary password. Please choose your own password to continue.
            </Alert>
            <ForcedChange role={user.role} />
          </div>
        </AuthCard>
      </div>
    </div>
  );
}
