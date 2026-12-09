import type { Metadata } from "next";
import { Card, EmptyState, ErrorState, Pagination } from "@/components/ui";
import { serverFetch } from "@/lib/api/server";
import { formatDate } from "@/lib/format";
import type { HotelReviewsPage as ReviewsData } from "@/lib/hotel-moderator";
import { DashboardShell, one } from "../dashboard";
import { ReviewReply } from "../review-reply";

export const metadata: Metadata = { title: "Hotel reviews", robots: { index: false } };

/** HTL-26 (Mohamed Hashad): guest reviews, with a reply form under each one that has no reply yet. */
export default async function HotelReviewsPage({ searchParams }: PageProps<"/moderator/hotel/reviews">) {
  const page = Math.max(1, Number(one((await searchParams).page)) || 1);
  return <DashboardShell tab="reviews">{(hotel) => <Reviews hotelId={hotel._id} page={page} />}</DashboardShell>;
}

async function Reviews({ hotelId, page }: { hotelId: string; page: number }) {
  let data: ReviewsData;
  try {
    data = await serverFetch<ReviewsData>(`/hotels/${hotelId}/reviews`, { query: { page } });
  } catch {
    return <ErrorState message="We couldn't load the reviews. Please refresh the page." />;
  }
  if (data.items.length === 0) return <EmptyState title="No reviews yet" description="Guest reviews will appear here after their stays." />;
  return (
    <>
      <p className="mb-4 text-sm text-ink-700">
        Average rating <strong>{data.averageRating?.toFixed(1) ?? "–"}</strong> / 5 from {data.ratingCount} review
        {data.ratingCount === 1 ? "" : "s"}
      </p>
      <ul className="stagger space-y-3">
        {data.items.map((r) => (
          <li key={r.id}>
            <Card className="p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-ink-900">{r.author.name}</p>
                <span className="text-sm text-ink-700" aria-label={`${r.rating} out of 5`}>
                  {"★".repeat(r.rating)}
                  {"☆".repeat(5 - r.rating)}
                </span>
              </div>
              <p className="mt-1 text-xs text-ink-500">{formatDate(r.createdAt)}</p>
              {r.comment && <p className="mt-2 whitespace-pre-line text-sm text-ink-800">{r.comment}</p>}
              <ReviewReply reviewId={r.id} reply={r.reply?.body ?? null} />
            </Card>
          </li>
        ))}
      </ul>
      <Pagination meta={data.meta} basePath="/moderator/hotel/reviews" />
    </>
  );
}
