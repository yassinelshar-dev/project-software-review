/**
 * Types shared by every page. They mirror the backend's DTOs; when you need a
 * response type for your own endpoints, add it in your area's folder (for
 * example src/lib/flights/types.ts), not here.
 */

export const UserRole = {
  USER: "user",
  ADMIN: "admin",
  AIRLINE_MODERATOR: "airline_moderator",
  HOTEL_MODERATOR: "hotel_moderator",
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const UserStatus = {
  ACTIVE: "active",
  SUSPENDED: "suspended",
  DEACTIVATED: "deactivated",
} as const;
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

/** GET /api/auth/me, GET /api/users/me (backend UserResponseDto). */
export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  phone: string | null;
  preferredCurrency: string | null;
  mustChangePassword: boolean;
  emailVerified: boolean;
  createdAt: string;
}

/** POST /api/auth/login and /api/auth/refresh. */
export interface LoginResponse {
  user: User;
  mustChangePassword: boolean;
  returnTo: string | null;
}

/** GEN-05: every list endpoint returns this, 10 items per page. */
export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}
export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta;
}

/** The backend's error body (ErrorResponseDto), for every 4xx/5xx. */
export interface ApiErrorBody {
  statusCode: number;
  error: string;
  code: string;
  message: string;
  details?: { field?: string; messages: string[] }[];
  path?: string;
  timestamp?: string;
}

/** Currencies the backend accepts (backend common/constants/currencies.ts). */
export const SUPPORTED_CURRENCIES = [
  "AED",
  "EGP",
  "EUR",
  "GBP",
  "JPY",
  "SAR",
  "USD",
] as const;
