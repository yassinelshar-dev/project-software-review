
import type { Metadata } from "next";
import {
  Badge,
  Card,
  Container,
  EmptyState,
  PageHeader,
  Pagination,
} from "@/components/ui";
import {
  UserRole,
  UserStatus,
  type Paginated,
  type User,
} from "@/lib/api/types";
import { serverFetch } from "@/lib/api/server";
import { AccountActions } from "./account-actions";
import { CreateModeratorForm } from "./create-moderator-form";

export const metadata: Metadata = {
  title: "Manage accounts",
};

interface PageProps {
  searchParams: Promise<{
    page?: string;
    search?: string;
    role?: string;
    status?: string;
  }>;
}

interface ProviderOption {
  id: string;
  name: string;
  status: string;
  code?: string;
}

const roleLabels: Record<string, string> = {
  user: "User",
  admin: "Admin",
  airline_moderator: "Airline moderator",
  hotel_moderator: "Hotel moderator",
};

const statusTones = {
  active: "success",
  suspended: "warning",
  deactivated: "danger",
} as const;

function getRole(value?: string) {
  return Object.values(UserRole).find((role) => role === value);
}

function getStatus(value?: string) {
  return Object.values(UserStatus).find((status) => status === value);
}

/**
 * ACC-13: the moderator form needs EVERY airline/hotel, not only the first
 * page of 10 (GEN-05), so read all pages.
 */
async function allProviders(path: string) {
  const first = await serverFetch<Paginated<ProviderOption>>(path);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, first.meta.totalPages - 1) }, (_, i) =>
      serverFetch<Paginated<ProviderOption>>(path, { query: { page: i + 2 } }),
    ),
  );
  return { ...first, items: [first, ...rest].flatMap((p) => p.items) };
}

export default async function AccountsPage({ searchParams }: PageProps) {
  const params = await searchParams;

  const page = Math.max(1, Number(params.page) || 1);
  const search = params.search?.trim() || undefined;
  const role = getRole(params.role);
  const status = getStatus(params.status);

  const [accounts, airlines, hotels] = await Promise.all([
    serverFetch<Paginated<User>>("/admin/accounts", {
      query: {
        page,
        search,
        role,
        status,
      },
    }),
    allProviders("/admin/providers/airlines"),
    allProviders("/admin/providers/hotels"),
  ]);

  return (
    <Container className="py-8">
      <PageHeader
        title="Accounts"
        description="View and manage registered users and moderators."
      />

      <Card
        title="Create moderator"
        description="Create an airline or hotel moderator and assign them to a provider."
        className="mb-6"
      >
        <CreateModeratorForm
          airlines={airlines.items}
          hotels={hotels.items}
        />
      </Card>

      <Card className="mb-6">
        <form
          method="GET"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="flex flex-col gap-1">
            <label
              htmlFor="search"
              className="text-sm font-medium text-ink-700"
            >
              Search
            </label>
            <input
              id="search"
              name="search"
              type="search"
              placeholder="Name or email"
              defaultValue={search}
              className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="role"
              className="text-sm font-medium text-ink-700"
            >
              Role
            </label>
            <select
              id="role"
              name="role"
              defaultValue={role ?? ""}
              className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
            >
              <option value="">All roles</option>
              <option value={UserRole.USER}>User</option>
              <option value={UserRole.ADMIN}>Admin</option>
              <option value={UserRole.AIRLINE_MODERATOR}>
                Airline moderator
              </option>
              <option value={UserRole.HOTEL_MODERATOR}>
                Hotel moderator
              </option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="status"
              className="text-sm font-medium text-ink-700"
            >
              Status
            </label>
            <select
              id="status"
              name="status"
              defaultValue={status ?? ""}
              className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
            >
              <option value="">All statuses</option>
              <option value={UserStatus.ACTIVE}>Active</option>
              <option value={UserStatus.SUSPENDED}>Suspended</option>
              <option value={UserStatus.DEACTIVATED}>Deactivated</option>
            </select>
          </div>

          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="h-10 rounded-lg bg-brand-600 px-5 text-sm font-medium text-white hover:bg-brand-700"
            >
              Apply filters
            </button>
            <a
              href="/admin/accounts"
              className="flex h-10 items-center rounded-lg border border-line px-4 text-sm font-medium text-ink-700 hover:bg-surface"
            >
              Clear
            </a>
          </div>
        </form>
      </Card>

      <Card
        title="All accounts"
        description={`${accounts.meta.totalItems} accounts found`}
      >
        {accounts.items.length === 0 ? (
          <EmptyState
            title="No accounts found"
            description="Try changing your search or filters."
            icon="👥"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-ink-500">
                  <th className="px-3 py-3 font-medium">Name</th>
                  <th className="px-3 py-3 font-medium">Email</th>
                  <th className="px-3 py-3 font-medium">Role</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Email verified</th>
                  <th className="px-3 py-3 font-medium">Created</th>
                  <th className="px-3 py-3 font-medium">Actions</th>
                </tr>
              </thead>

              <tbody>
                {accounts.items.map((account) => (
                  <tr
                    key={account.id}
                    className="border-b border-line last:border-0"
                  >
                    <td className="px-3 py-4 font-medium text-ink-900">
                      {account.name}
                    </td>

                    <td className="px-3 py-4 text-ink-700">
                      {account.email}
                    </td>

                    <td className="px-3 py-4">
                      {roleLabels[account.role] ?? account.role}
                    </td>

                    <td className="px-3 py-4">
                      <Badge tone={statusTones[account.status]}>
                        {account.status}
                      </Badge>
                    </td>

                    <td className="px-3 py-4">
                      {account.emailVerified ? "Yes" : "No"}
                    </td>

                    <td className="px-3 py-4 text-ink-700">
                      {new Date(account.createdAt).toLocaleDateString("en-EG")}
                    </td>

                    <td className="px-3 py-4">
                      <AccountActions
                        account={{
                          id: account.id,
                          name: account.name,
                          role: account.role,
                          status: account.status,
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          meta={accounts.meta}
          basePath="/admin/accounts"
          query={{ search, role, status }}
        />
      </Card>
    </Container>
  );
}
