// src/client.ts
// Trading 212 API client.
//
// Authentication is HTTP Basic using base64(API_KEY:API_SECRET), per
// https://docs.trading212.com/api. Both halves are required — the API key is
// not accepted on its own, so there is no single-key fallback.

import axios, { AxiosInstance } from 'axios';
import Bottleneck from 'bottleneck';
import pino from 'pino';
import { getConfig, Config } from './config.js';
import { Trading212Error, ApiError, AuthenticationError } from './errors.js';
import {
  AccountSummary,
  CashAccount,
  Dividend,
  Exchange,
  HistoricalOrderEntry,
  Instrument,
  Order,
  PaginatedResponse,
  PlaceOrderRequest,
  Position,
  Transaction,
  isAccountSummary,
  isCashAccount,
  isDividend,
  isExchange,
  isHistoricalOrderEntry,
  isInstrument,
  isOrder,
  isPaginatedResponse,
  isPosition,
  isTransaction,
} from './types.js';
import { z } from 'zod';
import {
  validateInput,
  TransactionPaginationSchema,
  TickerPaginationSchema,
  PlaceOrderSchema,
  OrderIdSchema,
} from './validation.js';

/** Pagination fields common to every history endpoint. */
export interface PaginationParams {
  /** Cursor from a previous response's `nextPagePath`. */
  cursor?: string | number;
  /** Items per page. API default 20, maximum 50. */
  limit?: number;
}

/** Parameters for `GET /equity/history/transactions`. */
export interface TransactionHistoryParams extends PaginationParams {
  /** Return transactions from this ISO 8601 time onward. */
  time?: string;
}

/**
 * Parameters for `GET /equity/history/dividends` and
 * `GET /equity/history/orders`.
 */
export interface TickerHistoryParams extends PaginationParams {
  /** Restrict results to a single instrument. */
  ticker?: string;
}

/** Maps an order type to the endpoint that places it. */
const ORDER_ENDPOINTS = {
  MARKET: '/equity/orders/market',
  LIMIT: '/equity/orders/limit',
  STOP: '/equity/orders/stop',
  STOP_LIMIT: '/equity/orders/stop_limit',
} as const;

/**
 * Trading 212 API client with built-in validation and rate limiting.
 *
 * Features:
 * - HTTP Basic authentication (API key + secret)
 * - Input validation using Zod schemas
 * - Rate limiting (configurable, default 50 requests/minute)
 * - Comprehensive error handling
 * - Audit logging for write operations
 */
export class Trading212Client {
  private axiosInstance: AxiosInstance;
  private rateLimiter: Bottleneck;
  private logger: pino.Logger;
  private config: Config;

  /**
   * Creates a new Trading 212 API client.
   *
   * Credentials come from the environment by default. To override them, pass
   * **both** halves — they are a matched pair, and overriding only one would
   * silently combine a caller-supplied key with an environment secret (or vice
   * versa), producing a 401 that looks like a bad key.
   *
   * @param apiKey Override for the API key. Requires `apiSecret`.
   * @param apiSecret Override for the API secret. Requires `apiKey`.
   * @throws {Error} If configuration is invalid or credentials are incomplete.
   */
  constructor(apiKey?: string, apiSecret?: string) {
    if ((apiKey === undefined) !== (apiSecret === undefined)) {
      throw new Error(
        'Trading212Client requires both apiKey and apiSecret, or neither. ' +
          'They are a matched pair — supplying one and inheriting the other ' +
          'from the environment mixes credentials from different key pairs.',
      );
    }

    this.config = getConfig();
    const key = apiKey || this.config.apiKey;
    const secret = apiSecret || this.config.apiSecret;

    if (!key) {
      throw new Error(
        'API key is required. Provide via constructor or TRADING212_API_KEY env var.',
      );
    }

    if (!secret) {
      throw new Error(
        'API secret is required. Provide via constructor or TRADING212_API_SECRET ' +
          'env var. Trading 212 does not accept the API key on its own.',
      );
    }

    // HTTP Basic: base64(key:secret). This is the only accepted scheme.
    const authHeader = `Basic ${Buffer.from(`${key}:${secret}`).toString(
      'base64',
    )}`;

    this.axiosInstance = axios.create({
      baseURL: this.config.baseUrl,
      timeout: this.config.timeout,
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
    });

    this.rateLimiter = new Bottleneck({
      maxConcurrent: 1,
      minTime: (60 * 1000) / this.config.rateLimit,
      reservoir: this.config.rateLimit,
      reservoirRefreshAmount: this.config.rateLimit,
      reservoirRefreshInterval: 60 * 1000,
    });

    this.logger = pino({ level: 'info' }, pino.destination(2));

    // Add response interceptor for error handling
    this.axiosInstance.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response) {
          const status = error.response.status;
          const message = error.response.data?.message || error.message;
          const sanitized = this.sanitizeErrorMessage(message);

          if (status === 401 || status === 403) {
            // 403 means the key is valid but lacks the endpoint's scope; the
            // response body names which one. Keep the real status so callers
            // can tell the two apart.
            throw new AuthenticationError(
              status === 403
                ? `Forbidden — the API key is missing the scope this endpoint requires. ${sanitized}`
                : sanitized,
              status,
            );
          } else if (status === 429) {
            // Per-endpoint limits are much tighter than the global ceiling —
            // e.g. instruments is 1 req/50s. Surface the reset hint the API
            // sends back so callers know how long to wait.
            const resetAt = error.response.headers?.['x-ratelimit-reset'];
            throw new ApiError(
              `Rate limit exceeded for this endpoint.${
                resetAt ? ` Retry after ${resetAt} (unix seconds).` : ''
              }`,
              status,
            );
          } else {
            throw new ApiError(sanitized, status);
          }
        } else {
          throw new Trading212Error(error.message);
        }
      },
    );
  }

  /**
   * Strips long token-like substrings from error messages to avoid leaking keys.
   */
  private sanitizeErrorMessage(message: string): string {
    return message.replace(/[a-zA-Z0-9_-]{25,}/g, '[REDACTED]');
  }

  private auditLog(operation: string, details: Record<string, unknown>): void {
    this.logger.info(
      { operation, details, timestamp: new Date().toISOString() },
      `Audit: ${operation}`,
    );
  }

  /** Whether write operations (place_order, cancel_order) are enabled. */
  get writesEnabled(): boolean {
    return this.config.allowWrites;
  }

  /**
   * Issues a rate-limited GET and validates the payload against a guard.
   * @param path Endpoint path, relative to the configured base URL.
   * @param guard Type guard the response must satisfy.
   * @param label Human-readable name used in error messages.
   * @param params Optional query parameters.
   */
  private async get<T>(
    path: string,
    guard: (value: unknown) => value is T,
    label: string,
    params?: Record<string, unknown>,
  ): Promise<T> {
    return this.rateLimiter.schedule(async () => {
      const response = await this.axiosInstance.get(path, { params });

      if (!response || response.data === null || response.data === undefined) {
        throw new ApiError('Empty response from Trading 212 API');
      }

      const data: unknown = response.data;

      if (!guard(data)) {
        throw new ApiError(
          `Unexpected ${label} structure from API. Received: ${JSON.stringify(
            data,
          ).substring(0, 200)}`,
        );
      }

      return data;
    });
  }

  /**
   * Issues a rate-limited GET returning an array, validating each element.
   */
  private async getArray<T>(
    path: string,
    guard: (value: unknown) => value is T,
    label: string,
    params?: Record<string, unknown>,
  ): Promise<T[]> {
    return this.rateLimiter.schedule(async () => {
      const response = await this.axiosInstance.get(path, { params });

      if (!response || response.data === null || response.data === undefined) {
        throw new ApiError('Empty response from Trading 212 API');
      }

      const data: unknown = response.data;

      if (!Array.isArray(data)) {
        throw new ApiError(
          `Expected an array of ${label}. Received: ${JSON.stringify(
            data,
          ).substring(0, 200)}`,
        );
      }

      const failedIndex = data.findIndex((item) => !guard(item));
      if (failedIndex !== -1) {
        throw new ApiError(
          `Unexpected ${label} structure at index ${failedIndex}. Item: ${JSON.stringify(
            data[failedIndex],
          ).substring(0, 200)}`,
        );
      }

      return data as T[];
    });
  }

  /**
   * Issues a rate-limited GET for a paginated history endpoint.
   *
   * @param schema Per-endpoint parameter schema. Endpoints differ in which
   * filters they accept, and sending an unsupported one returns a 400.
   */
  private async getPaginated<T>(
    path: string,
    guard: (value: unknown) => value is T,
    label: string,
    params: PaginationParams,
    schema: z.ZodType<Record<string, unknown>>,
  ): Promise<PaginatedResponse<T>> {
    const validated = validateInput(schema, params ?? {});

    return this.rateLimiter.schedule(async () => {
      const response = await this.axiosInstance.get(path, {
        params: validated,
      });

      if (!response || !response.data) {
        throw new ApiError('Empty response from Trading 212 API');
      }

      const data: unknown = response.data;

      if (!isPaginatedResponse<T>(data)) {
        throw new ApiError(
          `Expected a paginated ${label} response with an "items" array. ` +
            `Received: ${JSON.stringify(data).substring(0, 300)}`,
        );
      }

      // Report the specific item that failed. Printing a truncated page hides
      // which entry is at fault, which turns a one-line fix into a bisect.
      const failedIndex = data.items.findIndex((item) => !guard(item));
      if (failedIndex !== -1) {
        throw new ApiError(
          `Unexpected ${label} structure at item ${failedIndex} of ` +
            `${data.items.length}. Item: ${JSON.stringify(
              data.items[failedIndex],
            ).substring(0, 400)}`,
        );
      }

      return data;
    });
  }

  // -------------------------------------------------------------------------
  // Account
  // -------------------------------------------------------------------------

  /**
   * Fetches the account summary: cash breakdown, investment totals, currency.
   * Endpoint: GET /equity/account/summary  (rate limit 1 req / 5s)
   */
  async getAccountSummary(): Promise<AccountSummary> {
    return this.get(
      '/equity/account/summary',
      isAccountSummary,
      'account summary',
    );
  }

  /**
   * Fetches cash balances from the legacy account endpoint.
   * Endpoint: GET /equity/account/cash
   *
   * @deprecated This path is no longer published in the API description,
   * though it is still served. Prefer {@link getAccountSummary}.
   */
  async getCash(): Promise<CashAccount> {
    return this.get('/equity/account/cash', isCashAccount, 'cash account');
  }

  // -------------------------------------------------------------------------
  // Portfolio
  // -------------------------------------------------------------------------

  /**
   * Fetches current open positions.
   * Endpoint: GET /equity/positions  (rate limit 1 req / 1s)
   * @param ticker Optional ticker filter.
   */
  async getPositions(ticker?: string): Promise<Position[]> {
    return this.getArray(
      '/equity/positions',
      isPosition,
      'positions',
      ticker ? { ticker } : undefined,
    );
  }

  // -------------------------------------------------------------------------
  // Orders
  // -------------------------------------------------------------------------

  /**
   * Fetches all pending orders.
   * Endpoint: GET /equity/orders  (rate limit 1 req / 5s)
   */
  async getOrders(): Promise<Order[]> {
    return this.getArray('/equity/orders', isOrder, 'orders');
  }

  /**
   * Fetches a single pending order by ID.
   * Endpoint: GET /equity/orders/{id}  (rate limit 1 req / 1s)
   */
  async getOrderById(orderId: number): Promise<Order> {
    const validatedOrderId = validateInput(OrderIdSchema, orderId);
    return this.get(`/equity/orders/${validatedOrderId}`, isOrder, 'order');
  }

  /**
   * Places a new order. Disabled unless TRADING212_ALLOW_WRITES=true.
   *
   * Routes to the endpoint matching `order.type`: there is no generic
   * POST /equity/orders. A positive `quantity` buys, a negative one sells.
   *
   * Endpoints: POST /equity/orders/{market,limit,stop,stop_limit}
   *
   * Note: these endpoints are not idempotent in the current beta — retrying a
   * request may create duplicate orders, so failures are not auto-retried.
   */
  async placeOrder(order: PlaceOrderRequest): Promise<Order> {
    if (!this.config.allowWrites) {
      throw new Trading212Error(
        'Write operations are disabled. Set TRADING212_ALLOW_WRITES=true to enable place_order.',
      );
    }

    const validated = validateInput(PlaceOrderSchema, order);
    const { type, ...body } = validated;
    const endpoint = ORDER_ENDPOINTS[type];

    return this.rateLimiter.schedule(async () => {
      try {
        this.auditLog('placeOrder_attempt', {
          endpoint,
          ticker: validated.ticker,
          quantity: validated.quantity,
          side: validated.quantity < 0 ? 'SELL' : 'BUY',
          type,
        });

        const response = await this.axiosInstance.post<Order>(endpoint, body);

        if (!response || !response.data) {
          throw new ApiError('Empty response from Trading 212 API');
        }

        if (!isOrder(response.data)) {
          throw new ApiError(
            `Unexpected order structure from API. Received: ${JSON.stringify(
              response.data,
            ).substring(0, 200)}`,
          );
        }

        this.auditLog('placeOrder_success', {
          orderId: response.data.id,
          ticker: validated.ticker,
        });
        return response.data;
      } catch (error) {
        this.auditLog('placeOrder_failed', {
          endpoint,
          ticker: validated.ticker,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    });
  }

  /**
   * Cancels a pending order. Disabled unless TRADING212_ALLOW_WRITES=true.
   * Endpoint: DELETE /equity/orders/{id}  (rate limit 50 req / 1m)
   */
  async cancelOrder(orderId: number): Promise<void> {
    if (!this.config.allowWrites) {
      throw new Trading212Error(
        'Write operations are disabled. Set TRADING212_ALLOW_WRITES=true to enable cancel_order.',
      );
    }

    const validatedOrderId = validateInput(OrderIdSchema, orderId);

    return this.rateLimiter.schedule(async () => {
      try {
        this.auditLog('cancelOrder_attempt', { orderId: validatedOrderId });
        await this.axiosInstance.delete(`/equity/orders/${validatedOrderId}`);
        this.auditLog('cancelOrder_success', { orderId: validatedOrderId });
      } catch (error) {
        this.auditLog('cancelOrder_failed', {
          orderId: validatedOrderId,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    });
  }

  // -------------------------------------------------------------------------
  // History
  // -------------------------------------------------------------------------

  /**
   * Fetches transaction history (deposits, withdrawals, fees, transfers).
   * Endpoint: GET /equity/history/transactions  (rate limit 6 req / 1m)
   * Accepts `cursor`, `limit` and `time` — but no `ticker` filter.
   */
  async getTransactionHistory(
    params: TransactionHistoryParams = {},
  ): Promise<PaginatedResponse<Transaction>> {
    return this.getPaginated(
      '/equity/history/transactions',
      isTransaction,
      'transactions',
      params,
      TransactionPaginationSchema,
    );
  }

  /**
   * Fetches dividend payment history.
   * Endpoint: GET /equity/history/dividends  (rate limit 6 req / 1m)
   * Accepts `cursor`, `limit` and `ticker` — but no `time` bound.
   */
  async getDividends(
    params: TickerHistoryParams = {},
  ): Promise<PaginatedResponse<Dividend>> {
    return this.getPaginated(
      '/equity/history/dividends',
      isDividend,
      'dividends',
      params,
      TickerPaginationSchema,
    );
  }

  /**
   * Fetches historical orders with their fill details.
   * Endpoint: GET /equity/history/orders  (rate limit 6 req / 1m)
   * Accepts `cursor`, `limit` and `ticker` — but no `time` bound.
   */
  async getOrderHistory(
    params: TickerHistoryParams = {},
  ): Promise<PaginatedResponse<HistoricalOrderEntry>> {
    return this.getPaginated(
      '/equity/history/orders',
      isHistoricalOrderEntry,
      'order history',
      params,
      TickerPaginationSchema,
    );
  }

  // -------------------------------------------------------------------------
  // Metadata
  // -------------------------------------------------------------------------

  /**
   * Fetches the full instruments catalogue.
   * Endpoint: GET /equity/metadata/instruments  (rate limit 1 req / 50s)
   * Note: returns 16,000+ instruments (large response).
   */
  async getInstruments(): Promise<Instrument[]> {
    return this.getArray(
      '/equity/metadata/instruments',
      isInstrument,
      'instruments',
    );
  }

  /**
   * Fetches supported exchanges and their working schedules.
   * Endpoint: GET /equity/metadata/exchanges  (rate limit 1 req / 30s)
   */
  async getExchanges(): Promise<Exchange[]> {
    return this.getArray(
      '/equity/metadata/exchanges',
      isExchange,
      'exchanges',
    );
  }

  /**
   * Closes the client and cleans up resources.
   */
  async close(): Promise<void> {
    await this.rateLimiter.stop();
  }
}
