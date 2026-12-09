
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

export const metadata: Metadata = {
  title: "Manage bookings",
};

interface PageProps {
  searchParams: Promise<{
    page?: string;
    type?: string;
    status?: string;
    from?: string;
    to?: string;
  }>;
}

interface AdminBooking {
  id: string;
  type: "flight" | "hotel";
  reference: string | null;
  user: {
    id: string;
    name: string;
    email: string;
  };
  provider: {
    id: string;
    name: string;
    code?: string;
  };
  startDate: string;
  endDate: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
}

function formatDate(value: string) {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString();
}

export default async function BookingsPage({ searchParams }: PageProps) {
  const params = await searchParams;

  const page = Math.max(1, Number(params.page) || 1);
  const type =
    params.type === "flight" || params.type === "hotel"
      ? params.type
      : "";
  const status = params.status ?? "";
  const from = params.from ?? "";
  const to = params.to ?? "";

  // ACC-17: a "to" date includes that whole day (the backend compares instants),
  // and an invalid filter is shown next to the filters instead of crashing the page.
  let result: Paginated<AdminBooking> | null = null;
  let failure: string | null = null;
  try {
    result = await serverFetch<Paginated<AdminBooking>>("/admin/bookings", {
      query: {
        page,
        type: type || undefined,
        status: status || undefined,
        from: from ? `${from}T00:00:00.000Z` : undefined,
        to: to ? `${to}T23:59:59.999Z` : undefined,
      },
    });
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    failure = errorMessage(e);
  }

  return (
    <Container className="py-8">
      <PageHeader
        title="All bookings"
        description="View and filter flight and hotel bookings across the platform."
      />

      <Card className="mb-6">
        <form method="GET" className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="type" className="text-sm font-medium text-ink-700">
              Booking type
            </label>
            <select
              id="type"
              name="type"
              defaultValue={type}
              className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
            >
              <option value="">All bookings</option>
              <option value="flight">Flights</option>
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
              defaultValue={status}
              className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
            >
              <option value="">All statuses</option>
              <option value="Pending Payment">Pending Payment</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Completed">Completed</option>
              <option value="Expired">Expired</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="from" className="text-sm font-medium text-ink-700">
              From
            </label>
            <input
              id="from"
              name="from"
              type="date"
              defaultValue={from}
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
              defaultValue={to}
              className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
            />
          </div>

          <button
            type="submit"
            className="h-10 rounded-lg bg-brand-600 px-5 text-sm font-medium text-white hover:bg-brand-700"
          >
            Apply filters
          </button>

          <a
            href="/admin/bookings"
            className="flex h-10 items-center rounded-lg border border-line px-4 text-sm font-medium text-ink-700 hover:bg-surface"
          >
            Clear
          </a>
        </form>
      </Card>

      {failure && (
        <div className="mb-6">
          <Alert tone="error" title="Could not load bookings">
            {failure}
          </Alert>
        </div>
      )}

      <Card
        title="Bookings"
        description={`${result?.meta.totalItems ?? 0} bookings found`}
      >
        {!result || result.items.length === 0 ? (
          <EmptyState
            title="No bookings found"
            description="There are no bookings matching your filters."
            icon="📋"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-ink-500">
                  <th className="px-3 py-3 font-medium">Reference</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Provider</th>
                  <th className="px-3 py-3 font-medium">Start date</th>
                  <th className="px-3 py-3 font-medium">End date</th>
                  <th className="px-3 py-3 font-medium">Amount</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                </tr>
              </thead>

              <tbody>
                {result.items.map((booking) => (
                  <tr
                    key={`${booking.type}-${booking.id}`}
                    className="border-b border-line last:border-0"
                  >
                    <td className="px-3 py-4 font-medium text-ink-900">
                      {booking.reference ?? booking.id}
                    </td>
                    <td className="px-3 py-4 capitalize">
                      {booking.type}
                    </td>
                    <td className="px-3 py-4">
                      <div className="font-medium text-ink-900">
                        {booking.user.name}
                      </div>
                      <div className="text-xs text-ink-500">
                        {booking.user.email}
                      </div>
                    </td>
                    <td className="px-3 py-4">
                      {booking.provider.name}
                    </td>
                    <td className="px-3 py-4">
                      {formatDate(booking.startDate)}
                    </td>
                    <td className="px-3 py-4">
                      {formatDate(booking.endDate)}
                    </td>
                    <td className="px-3 py-4">
                      {booking.amount} {booking.currency}
                    </td>
                    <td className="px-3 py-4">
                      <Badge>{booking.status}</Badge>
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
            basePath="/admin/bookings"
            query={{ type, status, from, to }}
          />
        )}
      </Card>
    </Container>
  );
}
