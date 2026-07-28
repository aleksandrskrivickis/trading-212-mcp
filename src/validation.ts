// src/validation.ts
// Input validation schemas using Zod.

import { z } from 'zod';
import { ValidationError } from './errors.js';

/**
 * Trading 212 ticker validation.
 *
 * Tickers are exchange-suffixed identifiers such as `AAPL_US_EQ`,
 * `CMCSA_US_EQ` or `VOD_EQ`, so underscores are required and 10 characters is
 * not enough. An earlier `^[A-Z0-9]{1,10}$` rule rejected every real ticker.
 */
export const TickerSchema = z
  .string()
  .regex(/^[A-Za-z0-9._-]{1,30}$/, {
    message:
      'Invalid ticker: expected a Trading 212 instrument id such as AAPL_US_EQ ' +
      '(letters, digits, "_", "." or "-", up to 30 characters)',
  })
  .describe('Trading 212 instrument ticker');

/**
 * Order ID validation. Order IDs are 64-bit integers, e.g. 52753330058.
 */
export const OrderIdSchema = z
  .number()
  .int('Invalid order ID: must be an integer')
  .positive('Invalid order ID: must be positive')
  .describe('Order identifier');

/**
 * Order quantity.
 *
 * A positive quantity buys, a negative quantity sells — this sign convention
 * is how the API expresses order side, so negatives must be allowed through.
 */
export const QuantitySchema = z
  .number()
  .refine((val) => Number.isFinite(val), {
    message: 'Invalid quantity: must be a finite number',
  })
  .refine((val) => val !== 0, {
    message:
      'Invalid quantity: must be non-zero (positive to buy, negative to sell)',
  })
  .describe('Share quantity; positive buys, negative sells');

/** Price validation (positive, finite). */
export const PriceSchema = z
  .number()
  .refine((val) => Number.isFinite(val), {
    message: 'Invalid price: must be a finite number',
  })
  .refine((val) => val > 0, { message: 'Invalid price: must be positive' })
  .describe('Price value');

/**
 * How long an order stays active. The API spells this `GOOD_TILL_CANCEL`;
 * `GTC` is rejected.
 */
export const TimeValiditySchema = z.enum(['DAY', 'GOOD_TILL_CANCEL']);

// ---------------------------------------------------------------------------
// Order placement — one schema per endpoint.
// ---------------------------------------------------------------------------

export const MarketOrderSchema = z.object({
  type: z.literal('MARKET'),
  ticker: TickerSchema,
  quantity: QuantitySchema,
  extendedHours: z.boolean().optional(),
});

export const LimitOrderSchema = z.object({
  type: z.literal('LIMIT'),
  ticker: TickerSchema,
  quantity: QuantitySchema,
  limitPrice: PriceSchema,
  timeValidity: TimeValiditySchema,
});

export const StopOrderSchema = z.object({
  type: z.literal('STOP'),
  ticker: TickerSchema,
  quantity: QuantitySchema,
  stopPrice: PriceSchema,
  timeValidity: TimeValiditySchema,
});

export const StopLimitOrderSchema = z.object({
  type: z.literal('STOP_LIMIT'),
  ticker: TickerSchema,
  quantity: QuantitySchema,
  stopPrice: PriceSchema,
  limitPrice: PriceSchema,
  timeValidity: TimeValiditySchema,
});

/**
 * Discriminated union over order type. Each variant enforces exactly the
 * fields its endpoint requires, so a LIMIT order without a limitPrice (or a
 * MARKET order carrying one) is rejected before it reaches the network.
 */
export const PlaceOrderSchema = z.discriminatedUnion('type', [
  MarketOrderSchema,
  LimitOrderSchema,
  StopOrderSchema,
  StopLimitOrderSchema,
]);

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

/**
 * Pagination parameters common to every history endpoint.
 * The API caps `limit` at 50 and defaults it to 20.
 */
export const PaginationSchema = z.object({
  cursor: z.union([z.string(), z.number()]).optional(),
  limit: z
    .number()
    .int('limit must be an integer')
    .min(1, 'limit must be at least 1')
    .max(50, 'limit must not exceed 50')
    .optional(),
});

/**
 * `GET /equity/history/transactions` — supports a `time` lower bound.
 *
 * Strict on purpose: this endpoint has no `ticker` filter, and sending one
 * earns a 400 "Bad filtering arguments" rather than being ignored.
 */
export const TransactionPaginationSchema = PaginationSchema.extend({
  time: z.string().optional(),
}).strict();

/**
 * `GET /equity/history/dividends` and `/equity/history/orders` — support a
 * `ticker` filter but no `time` bound. Strict for the same reason as above.
 */
export const TickerPaginationSchema = PaginationSchema.extend({
  ticker: TickerSchema.optional(),
}).strict();

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export const ConfigSchema = z.object({
  apiKey: z
    .string()
    .min(10, 'API key must be at least 10 characters')
    .regex(/^[a-zA-Z0-9_-]+$/, 'API key contains invalid characters'),
  // Required: the key is only valid as half of a Basic auth pair. Whitespace
  // is rejected because a stray newline from a copy-paste would corrupt the
  // Authorization header in a way that only shows up as a 401.
  apiSecret: z
    .string()
    .min(1, 'API secret must not be empty')
    .regex(/^\S+$/, 'API secret must not contain whitespace'),
  baseUrl: z
    .string()
    .url('Base URL must be a valid URL')
    .startsWith('https://', 'Base URL must use HTTPS'),
  timeout: z
    .number()
    .int('Timeout must be an integer')
    .min(1000, 'Timeout must be at least 1000ms')
    .max(60000, 'Timeout must not exceed 60000ms'),
});

/**
 * Validates and sanitizes input data.
 * @param schema Zod schema to validate against.
 * @param data Data to validate.
 * @returns Validated and sanitized data.
 * @throws {ValidationError} If validation fails, with a detailed message.
 */
export function validateInput<T>(schema: z.ZodType<T>, data: unknown): T {
  try {
    return schema.parse(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      // `issues` is the canonical field on ZodError in both zod 3 and 4.
      const messages = error.issues
        .map((e) => {
          const path = e.path.join('.');
          return path ? `${path}: ${e.message}` : e.message;
        })
        .join('; ');
      throw new ValidationError(`Validation failed: ${messages}`);
    }
    throw error;
  }
}
