// src/tools/shared.ts
// Helpers shared across tool implementations.

/** Safely extracts a message string from an `unknown` error. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
