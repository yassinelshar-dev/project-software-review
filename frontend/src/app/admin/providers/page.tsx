
import type { Metadata } from "next";
import {
  Alert,
  Badge,
  Card,
  Container,
  EmptyState,
  PageHeader,
  Pagination,
} from "@/components/ui";
import type { Paginated } from "@/lib/api/types";
import { ApiError, errorMessage } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import { ProviderActions } from "./provider-actions";
import { ProviderCreateForm } from "./provider-create-form";

export const metadata: Metadata = {
  title: "Manage providers",
};

interface PageProps {
  searchParams: Promise<{
    page?: string;
    type?: string;
    status?: string;
  }>;
}

interface Provider {
  id: string;
  name: string;
  status: "active" | "deactivated";
  code?: string;
}

const statusTones = {
  active: "success",
  deactivated: "danger",
} as const;

export default async function ProvidersPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const type = params.type === "hotel" ? "hotel" : "airline";
  const status =
    params.status === "active" || params.status === "deactivated"
      ? params.status
      : undefined;

  const endpoint =
    type === "airline"
      ? "/admin/providers/airlines"
      : "/admin/providers/hotels";

  // ACC-15: the backend filters by status, so pages and counts match the filter.
  let result: Paginated<Provider> | null = null;
  let failure: string | null = null;
  try {
    result = await serverFetch<Paginated<Provider>>(endpoint, {
      query: { page, status },
    });
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    failure = errorMessage(e);
  }

  const providers = result?.items ?? [];

  return (
    <Container className="py-8">
      <PageHeader
        title="Providers"
        description="Manage airline and hotel provider availability."
      />

      <ProviderCreateForm type={type} />

      <Card className="mb-6">
        <form method="GET" className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="type" className="text-sm font-medium text-ink-700">
              Provider type
            </label>
            <select
              id="type"
              name="type"
              defaultValue={type}
              className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
            >
              <option value="airline">Airlines</option>
              <option value="hotel">Hotels</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="status" className="text-sm font-medium text-ink-700">
              Status
            </label>
            <select
              id="status"
              name="status"
              defaultValue={status ?? ""}
              className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </div>

          <button
            type="submit"
            className="h-10 rounded-lg bg-brand-600 px-5 text-sm font-medium text-white hover:bg-brand-700"
          >
            Apply filters
          </button>
          <a
            href="/admin/providers"
            className="flex h-10 items-center rounded-lg border border-line px-4 text-sm font-medium text-ink-700 hover:bg-surface"
          >
            Clear
          </a>
        </form>
      </Card>

      {failure && (
        <div className="mb-6">
          <Alert tone="error" title="Could not load providers">
            {failure}
          </Alert>
        </div>
      )}

      <Card
        title={type === "airline" ? "Airlines" : "Hotels"}
        description={`${result?.meta.totalItems ?? 0} providers found`}
      >
        {providers.length === 0 ? (
          <EmptyState
            title="No providers found"
            description="There are no providers matching this filter."
            icon="🏢"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-ink-500">
                  <th className="px-3 py-3 font-medium">Name</th>
                  {type === "airline" && (
                    <th className="px-3 py-3 font-medium">Code</th>
                  )}
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {providers.map((provider) => (
                  <tr
                    key={provider.id}
                    className="border-b border-line last:border-0"
                  >
                    <td className="px-3 py-4 font-medium text-ink-900">
                      {provider.name}
                    </td>
                    {type === "airline" && (
                      <td className="px-3 py-4">{provider.code ?? "—"}</td>
                    )}
                    <td className="px-3 py-4">
                      <Badge tone={statusTones[provider.status]}>
                        {provider.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-4">
                      <ProviderActions provider={provider} type={type} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {result && (
          <Pagination
            meta={result.meta}
            basePath="/admin/providers"
            query={{ type, status }}
          />
        )}
      </Card>
    </Container>
  );
}
