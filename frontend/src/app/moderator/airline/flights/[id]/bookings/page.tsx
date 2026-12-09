import type { Metadata } from "next";
import { Container, EmptyState, ErrorState, PageHeader, Pagination } from "@/components/ui";
import { StatusBadge } from "@/components/flights/status-badge";
import { Tabs } from "@/components/flights/tabs";
import { serverFetch } from "@/lib/api/server";
import { ApiError, errorMessage } from "@/lib/api/error";
import { flightLinks } from "@/lib/flights/links";
import type { ModeratorBookings } from "@/lib/flights/types";
import { ExportCsvButton } from "./export-csv-button";

// Rendering: dynamic SSR. Moderator data is private and per request (cookies); the backend checks
// that the flight belongs to the moderator's airline.
export const metadata: Metadata = { title: "Flight bookings", robots: { index: false } };

const FILTERS = [
  { key: "", label: "All" },
  { key: "Confirmed", label: "Confirmed" },
  { key: "Cancelled", label: "Cancelled" },
];
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function FlightBookingsModeratorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const status = FILTERS.find((f) => f.key === first(sp.status))?.key ?? "";
  const page = Math.max(1, Number(first(sp.page)) || 1);
  const base = flightLinks.moderatorBookings(id);

  let data: ModeratorBookings | null = null;
  let error: { title: string; message: string } | null = null;
  try {
    data = await serverFetch<ModeratorBookings>(`/flights/${id}/bookings`, { query: { status, page } });
  } catch (e) {
    if (!(e instanceof ApiError)) throw e; // let Next.js redirects pass through
    error = {
      title: e.status === 403 ? "You can only view bookings of your own airline" : "Could not load the bookings",
      message: errorMessage(e),
    };
  }

  return (
    <Container size="lg" className="py-8">
      <PageHeader title="Bookings of this flight" actions={data ? <ExportCsvButton flightId={id} /> : undefined} />

      {error && <ErrorState title={error.title} message={error.message} />}

      {data && (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            {data.seatsRemaining.map((s) => (
              <div key={s.cabinClass} className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
                <p className="text-xs text-ink-500">{s.cabinClass} seats remaining</p>
                <p className="text-2xl font-semibold text-ink-900">{s.remaining}</p>
              </div>
            ))}
          </div>

          <Tabs
            items={FILTERS.map((f) => ({
              label: f.label,
              href: f.key ? `${base}?status=${f.key}` : base,
              active: f.key === status,
            }))}
          />

          {data.items.length === 0 ? (
            <div className="mt-6">
              <EmptyState
                icon="🧳"
                title="No bookings yet"
                description="Confirmed and cancelled bookings of this flight appear here."
              />
            </div>
          ) : (
            <div className="mt-6 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
              <table className="w-full min-w-[32rem] text-left text-sm">
                <thead className="bg-page text-xs uppercase text-ink-500">
                  <tr>
                    <th className="px-4 py-2">Reference</th>
                    <th className="px-4 py-2">Passengers</th>
                    <th className="px-4 py-2">Cabin</th>
                    <th className="px-4 py-2">Seats</th>
                    <th className="px-4 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-ink-700">
                  {data.items.map((b) => (
                    <tr key={b._id}>
                      <td className="px-4 py-3 font-medium text-ink-900">{b.reference ?? "-"}</td>
                      <td className="px-4 py-3">{b.passengers.map((p) => p.fullName).join(", ")}</td>
                      <td className="px-4 py-3">{b.cabinClass}</td>
                      <td className="px-4 py-3">{b.seatCount}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={b.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination meta={data.meta} basePath={base} query={{ status }} />
        </>
      )}
    </Container>
  );
}