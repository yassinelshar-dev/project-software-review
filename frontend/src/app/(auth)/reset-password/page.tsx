import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { Alert, ButtonLink } from "@/components/ui";
import { routes } from "@/lib/routes";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

/** ACC-07 (bonus): the page the emailed reset link opens. Dynamic SSR (token in the URL) + client form. */
export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const raw = (await searchParams).token;
  const token = Array.isArray(raw) ? raw[0] : raw;
  return (
    <AuthCard
      title="Choose a new password"
      footer={
        <Link href={routes.login()} className="font-medium text-brand-700 hover:underline">
          ← Back to log in
        </Link>
      }
    >
      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="space-y-4">
          <Alert tone="error">This link is incomplete. Please open the link from the email again, or request a new one.</Alert>
          <ButtonLink href={routes.forgotPassword} variant="secondary" className="w-full">
            Request a new link
          </ButtonLink>
        </div>
      )}
    </AuthCard>
  );
}
