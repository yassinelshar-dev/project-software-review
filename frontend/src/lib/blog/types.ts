import type { Paginated } from "@/lib/api/types";

/** Mirrors backend PostStatus (backend/src/blog/schemas/post.schema.ts). */
export const PostStatus = {
  DRAFT: "draft",
  PUBLISHED: "published",
} as const;
export type PostStatus = (typeof PostStatus)[keyof typeof PostStatus];

/** Business rules from backend DTOs and schemas (BLG-05, BLG-08, BLG-10, ACC-12). */
export const MAX_POST_TAGS = 5;
export const MAX_TAG_LENGTH = 30;
export const MAX_POST_IMAGES = 5;
export const MAX_COMMENT_LENGTH = 500;
export const MAX_SEARCH_QUERY_LENGTH = 100;
export const DELETED_USER_NAME = "Deleted user";

export interface PostAuthor {
  id: string;
  name: string;
}

export interface PostImage {
  imageId: string;
  url: string;
}

/** GET /api/posts, GET /api/posts/mine, GET /api/tags/:tag/posts (PostSummaryDto). */
export interface PostSummary {
  id: string;
  title: string;
  excerpt: string;
  author: PostAuthor;
  tags: string[];
  status: PostStatus;
  /** GEN-10: hidden by an admin. Only ever true in the author's own views (/posts/mine). */
  hidden: boolean;
  publishedAt: string | null;
  likeCount: number;
  commentCount: number;
  updatedAt: string;
}

/** GET /api/posts/:id/comments, POST /api/posts/:id/comments, PATCH /api/comments/:id (CommentDto). */
export interface CommentItem {
  id: string;
  postId: string;
  author: PostAuthor;
  body: string;
  createdAt: string;
  updatedAt: string;
}

/** PublicItinerarySummaryDto attached to PostDetailDto (BLG-13) and AuthorPageDto (BLG-12). */
export interface AttachedItinerary {
  id: string;
  title: string;
  countries: string[];
  startDate: string;
  dayCount: number;
  visibility: "private" | "public";
  updatedAt: string;
  author: PostAuthor;
}

/** GET /api/posts/:id, GET /api/posts/mine/:id, POST/PATCH /api/posts (PostDetailDto). */
export interface PostDetail extends PostSummary {
  body: string;
  images: PostImage[];
  comments: Paginated<CommentItem>;
  itinerary: AttachedItinerary | null;
}

/** POST /api/posts/:id/like, DELETE /api/posts/:id/like (LikeStateDto). */
export interface LikeState {
  liked: boolean;
  likeCount: number;
}

/** GET /api/authors/:id (AuthorPageDto). */
export interface AuthorPageData {
  id: string;
  name: string;
  joinedAt: string;
  posts: Paginated<PostSummary>;
  itineraries: Paginated<AttachedItinerary>;
}

/** Minimal shape from GET /api/itineraries for the BLG-13 itinerary selector. */
export interface MyItineraryOption {
  id: string;
  title: string;
  countries: string[];
  dayCount: number;
  startDate: string;
  visibility: "private" | "public";
}
