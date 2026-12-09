import { Badge, ButtonLink, Card } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { routes } from "@/lib/routes";

/** Nour's shared contract for Roba: public cards default to the public route.
 * The private list explicitly passes audience="owner"; no login/session data is read here.
 */
export interface ItineraryCardData {
  id: string;
  title: string;
  countries: string[];
  dayCount: number;
  startDate?: string;
  visibility?: "private" | "public";
}
export function ItineraryCard({
  itinerary,
  audience = "public",
}: {
  itinerary: ItineraryCardData;
  audience?: "owner" | "public";
}) {
  return (
    <Card title={<span className="break-words">{itinerary.title}</span>}>
      <div className="space-y-3">
        <p className="text-sm text-ink-700">
          {itinerary.countries.join(", ")} · {itinerary.dayCount} days
          {itinerary.startDate ? ` · ${formatDate(itinerary.startDate)}` : ""}
        </p>
        {itinerary.visibility && <Badge>{itinerary.visibility}</Badge>}
        <div>
          <ButtonLink
            variant="secondary"
            href={
              audience === "owner"
                ? routes.itinerary(itinerary.id)
                : routes.publicItinerary(itinerary.id)
            }
          >
            Open itinerary
          </ButtonLink>
        </div>
      </div>
    </Card>
  );
}
