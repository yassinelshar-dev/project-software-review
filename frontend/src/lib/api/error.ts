import type { ApiErrorBody } from "./types";

/**
 * Thrown by apiFetch / serverFetch for every non-2xx response. It carries the
 * backend's error body, so pages can show `message` and put field errors from
 * `details` next to the right input (ACC-01, GEN-02):
 *
 *   catch (e) {
 *     if (e instanceof ApiError) setErrors(e.fieldErrors); toast.error(e.message);
 *   }
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: NonNullable<ApiErrorBody["details"]>;

  constructor(status: number, body: Partial<ApiErrorBody> | null) {
    super(body?.message || defaultMessage(status));
    this.name = "ApiError";
    this.status = status;
    this.code = body?.code || (status === 0 ? "NETWORK_ERROR" : "UNKNOWN_ERROR");
    this.details = body?.details ?? [];
  }

  /** { fieldName: "first message" } for inline form errors. */
  get fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const d of this.details) {
      if (d.field && d.messages.length && !out[d.field]) out[d.field] = d.messages[0];
    }
    return out;
  }

  /** Errors that are not tied to a field (shown above the form). */
  get generalMessages(): string[] {
    return this.details.filter((d) => !d.field).flatMap((d) => d.messages);
  }
}

function defaultMessage(status: number): string {
  if (status === 0) return "Cannot reach the server. Check your connection and try again.";
  if (status >= 500) return "Something went wrong on our side. Please try again.";
  if (status === 404) return "Not found";
  return "The request could not be completed";
}

/** Any thrown value -> a message that can be shown to the user. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return "Something went wrong. Please try again.";
}
