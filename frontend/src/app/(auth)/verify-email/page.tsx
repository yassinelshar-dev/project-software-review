import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { VerifyEmail } from "./verify-email";

export const metadata: Metadata = { title: "Verify your email", robots: { index: false } };

/** ACC-02 (bonus): the page the emailed verification link opens. */
export default async function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  const raw = (await searchParams).token;
  const token = Array.isArray(raw) ? raw[0] : raw;
  return (
    <AuthCard title="Email verification">
      <VerifyEmail token={token ?? null} />
    </AuthCard>
  );
}
