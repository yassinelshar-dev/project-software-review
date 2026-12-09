import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { redirectIfLoggedIn } from "@/lib/auth/session";
import { routes, safeReturnTo } from "@/lib/routes";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

const notices: Record<string, { tone: "info" | "success" | "warning"; text: string }> = {
  expired: { tone: "warning", text: "Your session expired after 30 minutes of inactivity. Please log in again." },
  required: { tone: "info", text: "Please log in to continue. You will come back to where you were." },
  registered: { tone: "success", text: "Your account was created. We emailed you a verification link; you can log in now." },
  reset: { tone: "success", text: "Your password was changed. Log in with your new password." },
  deactivated: { tone: "info", text: "Your account has been deactivated. We're sorry to see you go." },
};

/** ACC-04 login. Dynamic SSR (reads the session to skip the form when already logged in) + client form. */
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  await redirectIfLoggedIn();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const returnTo = safeReturnTo(one(sp.returnTo));
  const notice = notices[one(sp.reason) ?? ""];

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to book trips and manage your plans."
      footer={
        <>
          New here?{" "}
          <Link href={routes.register} className="font-medium text-brand-700 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm returnTo={returnTo} notice={notice} defaultEmail={one(sp.email) ?? ""} />
    </AuthCard>
  );
}
