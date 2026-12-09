import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { redirectIfLoggedIn } from "@/lib/auth/session";
import { routes } from "@/lib/routes";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: "Create an account",
  description: "Create a free TravelPlanner account to book flights and hotels and plan itineraries.",
};

/** ACC-01 registration. Dynamic SSR (skips the form when logged in) + client form. */
export default async function RegisterPage() {
  await redirectIfLoggedIn();
  return (
    <AuthCard
      title="Create your account"
      subtitle="Book flights and hotels, and plan trips with budgets."
      footer={
        <>
          Already have an account?{" "}
          <Link href={routes.login()} className="font-medium text-brand-700 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthCard>
  );
}
