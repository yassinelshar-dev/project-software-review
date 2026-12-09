import type { ReactNode } from "react";
import { Container, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { AccountTabs } from "./account-tabs";

/** Every logged-in role has an account area (ACC-09, ACC-08, ACC-12). Dynamic SSR. */
export default async function AccountLayout({ children }: { children: ReactNode }) {
  await requireUser();
  return (
    <Container size="md" className="py-8">
      <PageHeader title="My account" description="Manage your profile, password and account." />
      <AccountTabs />
      <div className="mt-6 space-y-6">{children}</div>
    </Container>
  );
}
