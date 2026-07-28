// src/config.ts
// Configuration management

import { config as loadDotenv } from 'dotenv';
import { ConfigSchema, validateInput } from './validation.js';

// Load environment variables from .env (no-op if file missing)
loadDotenv();

export interface Config {
  apiKey: string;
  /**
   * API secret, paired with apiKey.
   *
   * Required. Trading 212 authenticates with HTTP Basic —
   * `Basic base64(apiKey:apiSecret)` (https://docs.trading212.com/api) — and
   * the key is not accepted on its own.
   */
  apiSecret: string;
  baseUrl: string;
  timeout: number;
  /** When true, write tools (place_order, cancel_order) are exposed. Defaults to false. */
  allowWrites: boolean;
  /** Max requests per minute the rate-limiter is configured for. */
  rateLimit: number;
}

const DEFAULT_BASE_URL = 'https://live.trading212.com/api/v0';

/**
 * Parses an integer environment variable, rejecting trailing garbage.
 *
 * `parseInt` alone accepts "50x" as 50, which silently applies a value the
 * operator did not write. An unset or empty variable falls back to `fallback`.
 */
function parseIntStrict(
  raw: string | undefined,
  fallback: number,
  name: string,
): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Invalid ${name}: must be an integer, got '${raw}'`);
  }
  return Number(trimmed);
}

/**
 * Reads & validates configuration from process.env.
 * @throws {Error} If TRADING212_API_KEY or TRADING212_API_SECRET is missing,
 * or any value is invalid.
 */
export const getConfig = (): Config => {
  const apiKey = process.env.TRADING212_API_KEY;
  const apiSecret = process.env.TRADING212_API_SECRET || undefined;
  // TRADING212_BASE_URL is the documented name; TRADING212_API_URL is accepted
  // as a deprecated alias for configs written against older versions.
  const baseUrl =
    process.env.TRADING212_BASE_URL ||
    process.env.TRADING212_API_URL ||
    DEFAULT_BASE_URL;

  const timeout = parseIntStrict(
    process.env.TRADING212_TIMEOUT,
    10000,
    'TRADING212_TIMEOUT',
  );

  const rateLimit = parseIntStrict(
    process.env.TRADING212_RATE_LIMIT,
    50,
    'TRADING212_RATE_LIMIT',
  );
  if (rateLimit < 1 || rateLimit > 100) {
    throw new Error(
      `Invalid TRADING212_RATE_LIMIT: must be between 1 and 100, got '${rateLimit}'`,
    );
  }

  if (!apiKey) {
    throw new Error('TRADING212_API_KEY environment variable is required');
  }

  // The API key is only accepted as one half of a key/secret pair, sent as
  // HTTP Basic. Fail here rather than letting a key-only config through to a
  // 401 that looks like a bad key.
  if (!apiSecret) {
    throw new Error(
      'TRADING212_API_SECRET environment variable is required. Trading 212 ' +
        'authenticates with an API key and secret pair sent as HTTP Basic; ' +
        'the key cannot be used on its own. Generate both in the Trading 212 app.',
    );
  }

  // Validate the API-related fields (apiKey, apiSecret, baseUrl, timeout).
  validateInput(ConfigSchema, { apiKey, apiSecret, baseUrl, timeout });

  const allowWrites =
    (process.env.TRADING212_ALLOW_WRITES || 'false').toLowerCase() === 'true';

  return {
    apiKey,
    apiSecret,
    baseUrl,
    timeout,
    allowWrites,
    rateLimit,
  };
};
