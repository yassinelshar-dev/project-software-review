import type { Metadata } from "next";
import { Badge, Card } from "@/components/ui";
import { serverFetch } from "@/lib/api/server";
import type { User } from "@/lib/api/types";
import { formatDate, humanize } from "@/lib/format";
import { ProfileForm } from "./profile-form";
import { ResendVerification } from "./resend-verification";

export const metadata: Metadata = { title: "My profile" };

/** ACC-09 view and edit profile. Dynamic SSR (the user's own data) + client form. */
export default async function ProfilePage() {
  const user = await serverFetch<User>("/users/me");
  return (
    <>
      <Card title="Account">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-500">Email</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-2 font-medium text-ink-900">
              {user.email}
              {user.emailVerified ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Not verified</Badge>}
            </dd>
          </div>
          <div>
            <dt className="text-ink-500">Account type</dt>
            <dd className="mt-1 font-medium text-ink-900">{humanize(user.role)}</dd>
          </div>
          <div>
            <dt className="text-ink-500">Member since</dt>
            <dd className="mt-1 font-medium text-ink-900">{formatDate(user.createdAt)}</dd>
          </div>
        </dl>
        {!user.emailVerified && (
          <div className="mt-5">
            <ResendVerification email={user.email} />
          </div>
        )}
      </Card>
      <Card title="Personal details" description="Your email address cannot be changed.">
        <ProfileForm user={user} />
      </Card>
    </>
  );
}
