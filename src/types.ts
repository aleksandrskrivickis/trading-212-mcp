// src/types.ts
// TypeScript interfaces for the Trading 212 Public API (v0).
//
// Shapes verified against the published OpenAPI description
// (https://docs.trading212.com/api) and against live responses on 2026-07-27.
//
// A note on the type guards below: they deliberately check only the small set
// of fields needed to use a response safely. An earlier revision asserted every
// documented field, and silently broke every caller when Trading 212 renamed
// fields on /equity/positions and /equity/orders. Guards here are gates, not
// schemas — extra or missing optional fields must not reject a payload.

// ============================================================================
// SHARED
// ============================================================================

/** Instrument stub embedded in positions, orders and dividends. */
export interface InstrumentRef {
  /** Unique instrument identifier, e.g. "AAPL_US_EQ". */
  ticker: string;
  /** Human-readable instrument name. */
  name: string;
  /** ISIN of the instrument. */
  isin: string;
  /** Instrument currency, ISO 4217. */
  currency: string;
}

/** Paginated response wrapper used by all history endpoints. */
export interface PaginatedResponse<T> {
  items: T[];
  /**
   * Path (or bare query string) for the next page, or null/absent on the last
   * page. Feed the `cursor` it carries back in via `PaginationParams.cursor`.
   */
  nextPagePath?: string | null;
}

// ============================================================================
// ACCOUNT
// ============================================================================

/**
 * Account summary — the documented account endpoint.
 * Endpoint: GET /equity/account/summary  (rate limit 1 req / 5s)
 */
export interface AccountSummary {
  cash: {
    /** Funds available for investing. */
    availableToTrade: number;
    /** Sum of cash inside all pies that is not yet invested. */
    inPies: number;
    /** Cash reserved for pending orders; not available for new positions. */
    reservedForOrders: number;
  };
  /** Primary account currency, ISO 4217. */
  currency: string;
  /** Primary trading account number. */
  id: number;
  investments: {
    /** Current value of all investments. */
    currentValue: number;
    /** All-time realised profit/loss across executed trades. */
    realizedProfitLoss: number;
    /** Cost basis of current investments. */
    totalCost: number;
    /** Unrealised profit/loss of current investments. */
    unrealizedProfitLoss: number;
  };
  /** Total account value in the primary currency. */
  totalValue: number;
}

/**
 * Cash balances from the legacy account endpoint.
 * Endpoint: GET /equity/account/cash
 *
 * This path is no longer in the published API description but is still served
 * and still returns this shape (verified 2026-07-27). Prefer
 * {@link AccountSummary} — treat this as deprecated and liable to removal.
 */
export interface CashAccount {
  /** Amount blocked by pending orders. */
  blocked: number;
  /** Free cash available for trading. */
  free: number;
  /** Total amount invested in positions. */
  invested: number;
  /** Cash allocated to pies/auto-invest. */
  pieCash: number;
  /** Profit/loss, all time. */
  ppl: number;
  /** Result (total returns). */
  result: number;
  /** Total cash. */
  total: number;
}

/** @deprecated Legacy shape retained for the existing test suite. */
export interface AccountInfo {
  id: string;
  cash: {
    free: number;
    total: number;
    ppl: number;
    result: number;
    interest: number;
    commission: number;
  };
}

// ============================================================================
// PORTFOLIO
// ============================================================================

/** Per-position monetary breakdown, in the account's primary currency. */
export interface PositionWalletImpact {
  /** Currency all wallet-impact figures are expressed in. */
  currency: string;
  /** Current market value of the position. */
  currentValue: number;
  /** Impact on value from currency rate changes. */
  fxImpact: number;
  /** Total cost paid for the position. */
  totalCost: number;
  /** Unrealised P/L, i.e. currentValue - totalCost. */
  unrealizedProfitLoss: number;
}

/**
 * An open portfolio position.
 * Endpoint: GET /equity/positions  (rate limit 1 req / 1s)
 *
 * Note: as of the 2026 API revision there is no top-level `ticker`, `ppl` or
 * `averagePrice` field — the ticker moved under `instrument` and the P/L
 * figures under `walletImpact`.
 */
export interface Position {
  /** Average price paid per share, in instrument currency. */
  averagePricePaid: number;
  /** ISO 8601 date the position was opened. */
  createdAt: string;
  /** Current price of a single share, in instrument currency. */
  currentPrice: number;
  /** Instrument this position is in. */
  instrument: InstrumentRef;
  /** Total quantity of shares owned. */
  quantity: number;
  /** Quantity available to trade. */
  quantityAvailableForTrading: number;
  /** Quantity currently held inside pies. */
  quantityInPies: number;
  /** Value/cost/P&L breakdown. */
  walletImpact: PositionWalletImpact;
}

// ============================================================================
// ORDERS
// ============================================================================

export type OrderType = 'LIMIT' | 'STOP' | 'MARKET' | 'STOP_LIMIT';
export type OrderSide = 'BUY' | 'SELL';
export type OrderStrategy = 'QUANTITY' | 'VALUE';

/**
 * How long an order stays active.
 * - `DAY`: cancelled automatically at the end of the trading day.
 * - `GOOD_TILL_CANCEL`: stays active until filled or cancelled.
 *
 * Note this is `GOOD_TILL_CANCEL`, not `GTC`.
 */
export type TimeInForce = 'DAY' | 'GOOD_TILL_CANCEL';

// The unions below mirror the enums Trading 212 documents. The runtime guards
// only check `typeof === 'string'`, so an added value passes validation and
// reaches callers even though it is not in the union — preferred over
// rejecting a live response for an unrecognised status.
export type OrderStatus =
  | 'LOCAL'
  | 'UNCONFIRMED'
  | 'CONFIRMED'
  | 'NEW'
  | 'CANCELLING'
  | 'CANCELLED'
  | 'PARTIALLY_FILLED'
  | 'FILLED'
  | 'REJECTED'
  | 'REPLACING'
  | 'REPLACED';

export type OrderInitiatedFrom =
  | 'API'
  | 'IOS'
  | 'ANDROID'
  | 'WEB'
  | 'SYSTEM'
  | 'AUTOINVEST'
  | 'INSTRUMENT_AUTOINVEST';

/**
 * An order, as returned by the pending-order and order-placement endpoints.
 * Endpoints: GET /equity/orders, GET /equity/orders/{id},
 *            POST /equity/orders/{market,limit,stop,stop_limit}
 *
 * Fields are widely optional because they depend on order type and strategy:
 * a VALUE order carries `value` but no `quantity`, a MARKET order carries
 * neither `limitPrice` nor `stopPrice`, and an unfilled order carries no
 * `filledValue`.
 */
export interface Order {
  /** System-generated order identifier. */
  id: number;
  /** Unique instrument identifier. */
  ticker: string;
  /** Current state in the order lifecycle. */
  status: OrderStatus;
  type: OrderType;
  /** Whether this is a BUY or a SELL. */
  side?: OrderSide;
  /** Placed by QUANTITY or by VALUE. */
  strategy?: OrderStrategy;
  /** Order currency, ISO 4217. */
  currency?: string;
  /** Instrument the order is against. */
  instrument?: InstrumentRef;
  /** Total shares requested. Negative means sell. Quantity orders only. */
  quantity?: number;
  /** Shares executed so far. Quantity orders only. */
  filledQuantity?: number;
  /** Total monetary value. Value orders only. */
  value?: number;
  /** Monetary value executed so far. Value orders only. */
  filledValue?: number;
  /** Applicable to LIMIT and STOP_LIMIT orders. */
  limitPrice?: number;
  /** Applicable to STOP and STOP_LIMIT orders. */
  stopPrice?: number;
  /** Whether the order may fill outside regular trading hours. */
  extendedHours?: boolean;
  /** How the order was initiated. */
  initiatedFrom?: OrderInitiatedFrom;
  /** How long the order stays active. */
  timeInForce?: TimeInForce;
  /** ISO 8601 creation timestamp. */
  createdAt?: string;
}

// ============================================================================
// ORDER PLACEMENT REQUESTS
// ============================================================================
//
// Trading 212 has a separate endpoint per order type; there is no single
// POST /equity/orders. In every case a positive `quantity` buys and a
// negative `quantity` sells.

/** Body for POST /equity/orders/market. */
export interface MarketOrderRequest {
  ticker: string;
  /** Positive to buy, negative to sell. */
  quantity: number;
  /** Allow filling outside the standard trading session. */
  extendedHours?: boolean;
}

/** Body for POST /equity/orders/limit. */
export interface LimitOrderRequest {
  ticker: string;
  /** Positive to buy, negative to sell. */
  quantity: number;
  limitPrice: number;
  timeValidity: TimeInForce;
}

/** Body for POST /equity/orders/stop. */
export interface StopOrderRequest {
  ticker: string;
  /** Positive to buy, negative to sell. */
  quantity: number;
  stopPrice: number;
  timeValidity: TimeInForce;
}

/** Body for POST /equity/orders/stop_limit. */
export interface StopLimitOrderRequest {
  ticker: string;
  /** Positive to buy, negative to sell. */
  quantity: number;
  stopPrice: number;
  limitPrice: number;
  timeValidity: TimeInForce;
}

/** Discriminated request accepted by the `place_order` tool. */
export type PlaceOrderRequest =
  | ({ type: 'MARKET' } & MarketOrderRequest)
  | ({ type: 'LIMIT' } & LimitOrderRequest)
  | ({ type: 'STOP' } & StopOrderRequest)
  | ({ type: 'STOP_LIMIT' } & StopLimitOrderRequest);

// ============================================================================
// METADATA
// ============================================================================

export type InstrumentType =
  | 'CRYPTOCURRENCY'
  | 'ETF'
  | 'FOREX'
  | 'FUTURES'
  | 'INDEX'
  | 'STOCK'
  | 'WARRANT'
  | 'CRYPTO'
  | 'CVR'
  | 'CORPACT';

/**
 * Tradeable instrument metadata.
 * Endpoint: GET /equity/metadata/instruments  (rate limit 1 req / 50s)
 */
export interface Instrument {
  /** Unique identifier, e.g. "AAPL_US_EQ". */
  ticker: string;
  type: InstrumentType;
  /** Full instrument name. */
  name: string;
  /** Short name. Note the capital N — the API does not return `shortname`. */
  shortName: string;
  isin: string;
  /** Instrument currency, ISO 4217. */
  currencyCode: string;
  maxOpenQuantity: number;
  /** Whether the instrument trades outside regular hours. */
  extendedHours?: boolean;
  /** References an id from the /equity/metadata/exchanges response. */
  workingScheduleId: number;
  /** ISO 8601 date the instrument was added to the platform. */
  addedOn: string;
}

/**
 * A single event in an exchange working schedule.
 *
 * Known `type` values include `OPEN`, `CLOSE`, `PRE_MARKET_OPEN`,
 * `AFTER_HOURS_OPEN`, `AFTER_HOURS_CLOSE`, `BREAK_START`, `BREAK_END`.
 * The set may grow, so this is typed as `string` rather than a union.
 */
export interface WorkingScheduleTimeEvent {
  /** ISO 8601 timestamp of the event. */
  date: string;
  type: string;
}

/** One trading session schedule for an exchange. */
export interface WorkingSchedule {
  /** Referenced by Instrument.workingScheduleId. */
  id: number;
  timeEvents: WorkingScheduleTimeEvent[];
}

/**
 * Exchange metadata.
 * Endpoint: GET /equity/metadata/exchanges  (rate limit 1 req / 30s)
 */
export interface Exchange {
  id: number;
  /** e.g. "London Stock Exchange". */
  name: string;
  workingSchedules: WorkingSchedule[];
}

// ============================================================================
// HISTORY
// ============================================================================

/**
 * Transaction types documented in the API description. The live API returns
 * values beyond this list — `INTEREST_ON_FREE_CASH` was observed on
 * 2026-07-28 — so {@link Transaction.type} is a plain `string`. These are
 * provided for comparison, not as an exhaustive set.
 *
 * Note it is `WITHDRAW`, not `WITHDRAWAL`.
 */
export const DOCUMENTED_TRANSACTION_TYPES = [
  'WITHDRAW',
  'DEPOSIT',
  'FEE',
  'TRANSFER',
] as const;

export type DocumentedTransactionType =
  (typeof DOCUMENTED_TRANSACTION_TYPES)[number];

/**
 * A cash movement to or from the account.
 * Endpoint: GET /equity/history/transactions  (rate limit 6 req / 1m)
 */
export interface Transaction {
  /**
   * e.g. `DEPOSIT`, `WITHDRAW`, `FEE`, `TRANSFER`, `INTEREST_ON_FREE_CASH`.
   * Deliberately a `string`: the published enum is incomplete, so a union here
   * would reject types the API genuinely returns.
   */
  type: string;
  /** Amount in the transaction currency. */
  amount: number;
  currency: string;
  /** Reference ID. */
  reference: string;
  /** ISO 8601 timestamp. */
  dateTime: string;
}

/**
 * A dividend or dividend-equivalent payment.
 * Endpoint: GET /equity/history/dividends  (rate limit 6 req / 1m)
 *
 * `type` is a wide and growing enum (ORDINARY, BONUS, DIVIDEND,
 * CAPITAL_GAINS, the *_MANUFACTURED_PAYMENT variants, and more), so it is
 * typed as `string` rather than a union that would go stale.
 */
export interface Dividend {
  ticker: string;
  instrument: InstrumentRef;
  /** Reference ID. */
  reference: string;
  /** Shares held at payment time. */
  quantity: number;
  /** Amount in the account's primary currency. */
  amount: number;
  /** The account's primary currency. */
  currency: string;
  /** Gross amount per share, in instrument currency. */
  grossAmountPerShare: number;
  amountInEuro: number;
  /** Instrument currency. */
  tickerCurrency?: string;
  /** ISO 8601 payment timestamp. */
  paidOn: string;
  /** Distribution type, e.g. "DIVIDEND", "ORDINARY", "CAPITAL_GAINS". */
  type: string;
}

export type FillTradingMethod = 'TOTV' | 'OTC';

/** Tax or fee charged against a fill. */
export interface FillTax {
  /** e.g. "CURRENCY_CONVERSION_FEE". */
  name: string;
  quantity: number;
  currency: string;
  /** ISO 8601 timestamp. */
  chargedAt: string;
}

/** Cash impact of a fill, in the account's primary currency. */
export interface FillWalletImpact {
  currency: string;
  netValue: number;
  realisedProfitLoss?: number;
  fxRate?: number;
  taxes?: FillTax[];
}

/**
 * The order half of a history entry.
 *
 * Widens {@link Order} because history also covers corporate actions — stock
 * splits, spin-offs, free-of-payment transfers — which are not tradeable order
 * types and need not carry `type` or `status`.
 */
export type HistoricalOrderInfo = Omit<Order, 'type' | 'status'> & {
  type?: OrderType;
  status?: OrderStatus;
};

/** Execution details for an order that traded. */
export interface OrderFill {
  id: number;
  /** Negative for sells. */
  quantity: number;
  price: number;
  /** e.g. "TRADE", "STOCK_SPLIT", "SPIN_OFF". */
  type: string;
  tradingMethod?: FillTradingMethod;
  /** ISO 8601 timestamp. */
  filledAt: string;
  walletImpact?: FillWalletImpact;
}

/**
 * One entry from order history: an order, plus its execution details when it
 * actually traded.
 * Endpoint: GET /equity/history/orders  (rate limit 6 req / 1m)
 *
 * **`fill` is optional.** History includes orders that never executed —
 * CANCELLED and REJECTED ones carry `filledQuantity: 0` and no `fill` at all.
 * Treating the fill as mandatory rejects those entries and, because the guard
 * runs over the whole page, loses every other order alongside them.
 */
export interface HistoricalOrderEntry {
  order: HistoricalOrderInfo;
  /** Absent when the order never executed. */
  fill?: OrderFill;
}

// ============================================================================
// TYPE GUARDS
// ============================================================================

const isRecord = (obj: unknown): obj is Record<string, any> =>
  typeof obj === 'object' && obj !== null && !Array.isArray(obj);

const isInstrumentRef = (obj: unknown): obj is InstrumentRef =>
  isRecord(obj) && typeof obj.ticker === 'string';

export function isAccountSummary(obj: any): obj is AccountSummary {
  return (
    isRecord(obj) &&
    isRecord(obj.cash) &&
    typeof obj.cash.availableToTrade === 'number' &&
    isRecord(obj.investments) &&
    typeof obj.totalValue === 'number' &&
    typeof obj.currency === 'string'
  );
}

export function isCashAccount(obj: any): obj is CashAccount {
  return (
    isRecord(obj) &&
    typeof obj.blocked === 'number' &&
    typeof obj.free === 'number' &&
    typeof obj.invested === 'number' &&
    typeof obj.pieCash === 'number' &&
    typeof obj.ppl === 'number' &&
    typeof obj.result === 'number' &&
    typeof obj.total === 'number'
  );
}

export function isPosition(obj: any): obj is Position {
  // Only `instrument.ticker` and `quantity` are asserted: both are needed to
  // identify the holding, and both are confirmed present on live responses.
  // Price and walletImpact fields are left unchecked so a future field rename
  // degrades the payload rather than rejecting it outright.
  return (
    isRecord(obj) &&
    isInstrumentRef(obj.instrument) &&
    typeof obj.quantity === 'number'
  );
}

export function isOrder(obj: any): obj is Order {
  return (
    isRecord(obj) &&
    typeof obj.id === 'number' &&
    typeof obj.ticker === 'string' &&
    typeof obj.status === 'string' &&
    ['LIMIT', 'MARKET', 'STOP', 'STOP_LIMIT'].includes(obj.type)
  );
}

export function isTransaction(obj: any): obj is Transaction {
  return (
    isRecord(obj) &&
    typeof obj.dateTime === 'string' &&
    typeof obj.reference === 'string' &&
    typeof obj.type === 'string' &&
    typeof obj.amount === 'number' &&
    typeof obj.currency === 'string'
  );
}

export function isDividend(obj: any): obj is Dividend {
  return (
    isRecord(obj) &&
    typeof obj.ticker === 'string' &&
    typeof obj.reference === 'string' &&
    typeof obj.quantity === 'number' &&
    typeof obj.amount === 'number' &&
    typeof obj.paidOn === 'string' &&
    typeof obj.type === 'string'
  );
}

export function isHistoricalOrderEntry(obj: any): obj is HistoricalOrderEntry {
  // Deliberately does NOT delegate to isOrder(). History includes corporate
  // actions — fill.type of STOCK_SPLIT, SPIN_OFF, FOP and similar — whose
  // `order` need not carry one of the four tradeable order types.
  if (!isRecord(obj)) return false;
  if (
    !isRecord(obj.order) ||
    typeof obj.order.id !== 'number' ||
    typeof obj.order.ticker !== 'string'
  ) {
    return false;
  }

  // A CANCELLED or REJECTED order never traded and carries no fill. Accept the
  // entry, and only check the fill's shape when one is actually present.
  if (obj.fill === undefined || obj.fill === null) return true;

  return (
    isRecord(obj.fill) &&
    typeof obj.fill.id === 'number' &&
    typeof obj.fill.quantity === 'number'
  );
}

export function isPaginatedResponse<T>(obj: any): obj is PaginatedResponse<T> {
  return (
    isRecord(obj) &&
    Array.isArray(obj.items) &&
    (obj.nextPagePath === undefined ||
      obj.nextPagePath === null ||
      typeof obj.nextPagePath === 'string')
  );
}

export function isInstrument(obj: any): obj is Instrument {
  return (
    isRecord(obj) &&
    typeof obj.ticker === 'string' &&
    typeof obj.name === 'string' &&
    typeof obj.isin === 'string' &&
    typeof obj.type === 'string' &&
    typeof obj.currencyCode === 'string'
  );
}

export function isExchange(obj: any): obj is Exchange {
  if (!isRecord(obj)) return false;
  if (typeof obj.id !== 'number' || typeof obj.name !== 'string') return false;
  if (!Array.isArray(obj.workingSchedules)) return false;
  return obj.workingSchedules.every(
    (s: any) =>
      isRecord(s) &&
      typeof s.id === 'number' &&
      Array.isArray(s.timeEvents) &&
      s.timeEvents.every(
        (e: any) =>
          isRecord(e) &&
          typeof e.date === 'string' &&
          typeof e.type === 'string',
      ),
  );
}

// ============================================================================
// DEPRECATED (kept for backward compatibility)
// ============================================================================

/**
 * @deprecated Use {@link isAccountSummary} instead.
 */
export function isAccountInfo(obj: any): obj is AccountInfo {
  return (
    isRecord(obj) &&
    typeof obj.id === 'string' &&
    isRecord(obj.cash) &&
    typeof obj.cash.free === 'number' &&
    typeof obj.cash.total === 'number' &&
    typeof obj.cash.ppl === 'number' &&
    typeof obj.cash.result === 'number' &&
    typeof obj.cash.interest === 'number' &&
    typeof obj.cash.commission === 'number'
  );
}
