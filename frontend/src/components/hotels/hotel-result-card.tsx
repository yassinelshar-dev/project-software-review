import Image from "next/image";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { hotelLocation } from "@/lib/hotels/destinations";
import type { HotelSearchItem, HotelSearchQuery } from "@/lib/hotels/types";
import { routes } from "@/lib/routes";

export function HotelResultCard({ hotel, query }: { hotel: HotelSearchItem; query: HotelSearchQuery }) {
  // HTL-02/15: carry the searched stay into details using its public query contract.
  const detailsQuery = new URLSearchParams({
    checkInDate: query.checkInDate,
    checkOutDate: query.checkOutDate,
    rooms: String(query.rooms),
  });

  return (
    <Card className="h-full">
      <div className="flex h-full flex-col gap-4">
        {hotel.photos[0] ? (
          <Image unoptimized src={hotel.photos[0]} alt={`${hotel.name} property photo`} width={640} height={360} className="aspect-video w-full rounded-lg object-cover" />
        ) : (
          <div className="grid aspect-video place-content-center rounded-lg bg-brand-50 text-center text-sm text-ink-500">
            <span aria-hidden className="mb-2 text-3xl">⌂</span>
            No photo available
          </div>
        )}
        <div>
          <Badge>{hotel.starClass}-star classification</Badge>
          <h3 className="mt-2 break-words text-lg font-semibold text-ink-900">{hotel.name}</h3>
          <p className="mt-1 text-sm text-ink-500">{hotelLocation(hotel.cityId, hotel.countryCode)}</p>
          <p className="mt-1 break-words text-sm text-ink-500">{hotel.address}</p>
        </div>
        <p className="text-sm text-ink-700">
          {hotel.averageRating === null ? "No guest ratings yet" : `${hotel.averageRating} / 5 guest rating · ${hotel.ratingCount} review${hotel.ratingCount === 1 ? "" : "s"}`}
        </p>
        {hotel.amenities.length > 0 && (
          <ul aria-label="Amenities" className="flex flex-wrap gap-2">
            {hotel.amenities.map((amenity, index) => <li key={`${amenity}:${index}`} className="max-w-full break-words rounded-lg bg-page px-2 py-1 text-xs text-ink-700">{amenity}</li>)}
          </ul>
        )}
        <div className="mt-auto space-y-2 border-t border-line pt-4">
          {/* HTL-12 / PAY-04: display both backend quotes; never calculate a reservation total. */}
          <p className="text-xl font-semibold text-ink-900">{formatMoney(hotel.pricePerNight, hotel.currency)}<span className="text-sm font-normal text-ink-500"> / night</span></p>
          <p className="text-xs text-ink-500">Cheapest qualifying room</p>
          <p className="text-sm text-ink-700">That room for {hotel.nights} night{hotel.nights === 1 ? "" : "s"}: {formatMoney(hotel.cheapestQualifyingRoomStayPrice, hotel.currency)}</p>
          <p className="text-sm text-ink-500">{hotel.availableRoomCount} room{hotel.availableRoomCount === 1 ? "" : "s"} available in this search</p>
          <div className="flex flex-wrap gap-2 pt-2">
            <ButtonLink prefetch={false} href={routes.bookHotel(hotel._id, { checkIn: query.checkInDate, checkOut: query.checkOutDate, rooms: query.rooms })}>Choose rooms</ButtonLink>
            <ButtonLink prefetch={false} href={`${routes.hotel(hotel._id)}?${detailsQuery}`} variant="ghost" size="sm">Details</ButtonLink>
          </div>
        </div>
      </div>
    </Card>
  );
}
