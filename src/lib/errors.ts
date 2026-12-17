import { ConvexError } from "convex/values";

/** An error written for people, raised in the browser (e.g. a failed postcode lookup). */
export class UserError extends Error {}

/** Messages from ConvexError are written for people; anything else gets a generic message. */
export function errorMessage(e: unknown): string {
  if (e instanceof ConvexError && typeof e.data === "string") return e.data;
  if (e instanceof UserError) return e.message;
  return "Something went wrong. Please try again.";
}
