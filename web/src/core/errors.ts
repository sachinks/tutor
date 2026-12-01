import { ApiError } from "./api";

/** The server's own message for API errors; a plain one when the server can't be reached. */
export function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : "Can't reach TUTOR right now. Please try again.";
}
