"use client";

import { ChangePasswordForm } from "@/components/auth/change-password-form";
import type { UserRole } from "@/lib/api/types";
import { homeFor } from "@/lib/routes";
import { hardNavigate } from "@/lib/navigation";

export function ForcedChange({ role }: { role: UserRole }) {
  return (
    <ChangePasswordForm
      submitLabel="Save and continue"
      // Full reload: the header and every server component see the cleared flag.
      onChanged={() => hardNavigate(homeFor(role))}
    />
  );
}
