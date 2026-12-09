/** BON-02 favourites, mirroring backend/src/favourites/dto/favourite.dto.ts. Owner: Youssef Khafagy. */

export type FavouriteType = "hotel" | "itinerary";

/** GET /api/favourites (paginated, newest first). */
export interface Favourite {
  id: string;
  targetType: FavouriteType;
  targetId: string;
  /** null when the item is no longer available (never shows a private title). */
  name: string | null;
  /** false when the hotel was deactivated or deleted, or the itinerary is no longer public. */
  available: boolean;
  hotel?: { starClass: number; averageRating: number | null; cityId: string } | null;
  itinerary?: { authorName: string; countries: string[]; dayCount: number } | null;
  savedAt: string;
}
