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
import { ApiError, errorMessage } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Admin dashboard",
};

interface AnalyticsFigures {
  bookings: number;
  cancelled: number;
  grossRevenue: number;
  refunds: number;
  netRevenue: number;
}

interface ProviderAnalytics extends AnalyticsFigures {
  providerType: "airline" | "hotel";
  providerId: string;
  name: string;
}

interface AnalyticsResponse {
  from: string;
  to: string;
  currency: string;
  totals: AnalyticsFigures;
  items: ProviderAnalytics[];
  meta: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

interface PageProps {
  searchParams: Promise<{
    from?: string;
    to?: string;
    providerType?: string;
    page?: string;
  }>;
}

function formatMoney(value: number, currency: string) {
  return new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

function SummaryCard({
  title,
  value,
  description,
}: {
  title: string;
  value: string;
  description: string;
}) {
  return (
    <Card>
      <p className="text-sm font-medium text-ink-500">{title}</p>
      <p className="mt-2 text-2xl font-semibold text-ink-900">{value}</p>
      <p className="mt-1 text-xs text-ink-500">{description}</p>
    </Card>
  );
}

export default async function AdminDashboard({ searchParams }: PageProps) {
  const params = await searchParams;

  const page = Math.max(1, Number(params.page) || 1);
  const providerType =
    params.providerType === "airline" || params.providerType === "hotel"
      ? params.providerType
      : undefined;

  // An invalid filter (e.g. "from" after "to") is a 400 from the backend:
  // show it next to the filters instead of crashing the page.
  let analytics: AnalyticsResponse | null = null;
  let failure: string | null = null;
  try {
    analytics = await serverFetch<AnalyticsResponse>("/admin/analytics", {
      query: {
        from: params.from,
        to: params.to,
        providerType,
        page,
      },
    });
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    failure = errorMessage(e);
  }

  return (
    <Container className="py-8">
      <PageHeader
        title="Admin dashboard"
        description="Overview of platform bookings and provider revenue."
      />

      {failure && (
        <div className="mb-6">
          <Alert tone="error" title="Could not load analytics">
            {failure}
          </Alert>
        </div>
      )}

      <form
        method="GET"
        className="mb-6 flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="from" className="text-sm font-medium text-ink-700">
            From
          </label>
          <input
            id="from"
            name="from"
            type="date"
            defaultValue={analytics?.from ?? params.from}
            className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="to" className="text-sm font-medium text-ink-700">
            To
          </label>
          <input
            id="to"
            name="to"
            type="date"
            defaultValue={analytics?.to ?? params.to}
            className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="providerType"
            className="text-sm font-medium text-ink-700"
          >
            Provider type
          </label>
          <select
            id="providerType"
            name="providerType"
            defaultValue={providerType ?? ""}
            className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
          >
            <option value="">All providers</option>
            <option value="airline">Airlines</option>
            <option value="hotel">Hotels</option>
          </select>
        </div>

        <button
          type="submit"
          className="h-10 rounded-lg bg-brand-600 px-5 text-sm font-medium text-white hover:bg-brand-700"
        >
          Apply filters
        </button>
      </form>

      {analytics && (
        <>
          <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <SummaryCard
              title="Total bookings"
              value={analytics.totals.bookings.toLocaleString("en-EG")}
              description="Confirmed bookings in this period"
            />
            <SummaryCard
              title="Cancelled bookings"
              value={analytics.totals.cancelled.toLocaleString("en-EG")}
              description="Bookings later cancelled"
            />
            <SummaryCard
              title="Gross revenue"
              value={formatMoney(analytics.totals.grossRevenue, analytics.currency)}
              description="Before refunds"
            />
            <SummaryCard
              title="Refunds"
              value={formatMoney(analytics.totals.refunds, analytics.currency)}
              description="Cancellation refunds"
            />
            <SummaryCard
              title="Net revenue"
              value={formatMoney(analytics.totals.netRevenue, analytics.currency)}
              description="After refunds"
            />
          </section>

          <Card
            title="Provider performance"
            description={`Analytics from ${analytics.from} to ${analytics.to}`}
          >
            {analytics.items.length === 0 ? (
              <EmptyState
                title="No analytics available"
                description="There are no confirmed bookings for the selected period and provider type."
                icon="📊"
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-ink-500">
                      <th className="px-3 py-3 font-medium">Provider</th>
                      <th className="px-3 py-3 font-medium">Type</th>
                      <th className="px-3 py-3 text-right font-medium">Bookings</th>
                      <th className="px-3 py-3 text-right font-medium">Cancelled</th>
                      <th className="px-3 py-3 text-right font-medium">Gross revenue</th>
                      <th className="px-3 py-3 text-right font-medium">Refunds</th>
                      <th className="px-3 py-3 text-right font-medium">Net revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.items.map((provider) => (
                      <tr
                        key={`${provider.providerType}-${provider.providerId}`}
                        className="border-b border-line last:border-0"
                      >
                        <td className="px-3 py-4 font-medium text-ink-900">
                          {provider.name}
                        </td>
                        <td className="px-3 py-4">
                          <Badge
                            tone={
                              provider.providerType === "airline"
                                ? "info"
                                : "success"
                            }
                          >
                            {provider.providerType === "airline"
                              ? "Airline"
                              : "Hotel"}
                          </Badge>
                        </td>
                        <td className="px-3 py-4 text-right tabular-nums">
                          {provider.bookings}
                        </td>
                        <td className="px-3 py-4 text-right tabular-nums">
                          {provider.cancelled}
                        </td>
                        <td className="px-3 py-4 text-right tabular-nums">
                          {formatMoney(provider.grossRevenue, analytics.currency)}
                        </td>
                        <td className="px-3 py-4 text-right tabular-nums">
                          {formatMoney(provider.refunds, analytics.currency)}
                        </td>
                        <td className="px-3 py-4 text-right font-medium tabular-nums">
                          {formatMoney(provider.netRevenue, analytics.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <Pagination
              meta={analytics.meta}
              basePath="/admin"
              query={{
                from: params.from,
                to: params.to,
                providerType,
              }}
            />
          </Card>
        </>
      )}
    </Container>
  );
}
