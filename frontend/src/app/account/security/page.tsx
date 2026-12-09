import type { Metadata } from "next";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { Card } from "@/components/ui";
import { UserRole } from "@/lib/api/types";
import { requireUser } from "@/lib/auth/session";
import { DeactivateAccount } from "./deactivate-account";

export const metadata: Metadata = { title: "Password & security" };

/** ACC-08 change password, ACC-12 deactivate account. Dynamic SSR + client forms. */
export default async function SecurityPage() {
  const user = await requireUser();
  return (
    <>
      <Card title="Change password" description="Other devices are logged out after a password change.">
        <ChangePasswordForm />
      </Card>
      {user.role === UserRole.USER && (
        <Card title="Deactivate account" className="border-danger-600/30">
          <DeactivateAccount />
        </Card>
      )}
    </>
  );
}
