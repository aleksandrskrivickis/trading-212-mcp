// src/errors.ts
// Error handling

export class Trading212Error extends Error {
  constructor(message: string, public statusCode?: number) {
    super(message);
    this.name = 'Trading212Error';
  }
}

export class ApiError extends Trading212Error {
  constructor(message: string, statusCode?: number) {
    super(message, statusCode);
    this.name = 'ApiError';
  }
}

/**
 * Raised for 401 (bad key) and 403 (key lacks the required scope).
 *
 * Pass the real status through — a 403 means the credentials are fine but the
 * key is missing a scope, which is a different fix from a 401.
 */
export class AuthenticationError extends Trading212Error {
  constructor(message: string = 'Authentication failed', statusCode = 401) {
    super(message, statusCode);
    this.name = 'AuthenticationError';
  }
}

/** Raised by `validateInput` when input fails its Zod schema. */
export class ValidationError extends Trading212Error {
  constructor(message: string) {
    super(message, 400);
    this.name = 'ValidationError';
  }
}