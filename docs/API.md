# Trading 212 MCP API Reference

Reference for the tools this server exposes, the shapes they return, and the
behaviour of the underlying Trading 212 API.

Verified against [docs.trading212.com/api](https://docs.trading212.com/api) and
live responses on 2026-07-27.

- [Tools](#tools)
- [Type definitions](#type-definitions)
- [Error handling](#error-handling)
- [Rate limiting](#rate-limiting)
- [Pagination](#pagination)
- [Not implemented](#not-implemented)

## Tools

Read tools are always available. Write tools appear only when
`TRADING212_ALLOW_WRITES=true`.

---

### `get_account_summary`

Cash breakdown, investment totals and the account's primary currency.

**Endpoint**: `GET /equity/account/summary` — rate limit 1 req/5s
**Parameters**: none

```json
{
  "cash": {
    "availableToTrade": 5046.56,
    "inPies": 166.18,
    "reservedForOrders": 0
  },
  "currency": "GBP",
  "id": 12345678,
  "investments": {
    "currentValue": 80436.96,
    "totalCost": 86425.95,
    "unrealizedProfitLoss": -6155.17,
    "realizedProfitLoss": 41870.55
  },
  "totalValue": 85483.52
}
```

---

### `get_account_cash`

> **Deprecated.** This path is no longer published in the Trading 212 API
> description, though it is still served. Prefer `get_account_summary`.

**Endpoint**: `GET /equity/account/cash`
**Parameters**: none

```json
{
  "free": 5046.56,
  "total": 85483.52,
  "ppl": -6155.17,
  "result": 41870.55,
  "invested": 86425.95,
  "pieCash": 166.18,
  "blocked": 0
}
```

---

### `get_portfolio_positions`

All open positions.

**Endpoint**: `GET /equity/positions` — rate limit 1 req/1s

| Parameter | Type | Required | Description |
|---|---|---|---|
| `ticker` | string | no | Filter to a single instrument |

```json
[
  {
    "instrument": {
      "ticker": "CALM_US_EQ",
      "name": "Cal-Maine Foods",
      "isin": "US1280302027",
      "currency": "USD"
    },
    "createdAt": "2026-01-13T16:30:02.000+02:00",
    "quantity": 20.22241867,
    "quantityAvailableForTrading": 20.22241867,
    "quantityInPies": 18.73136547,
    "averagePricePaid": 73.37852663,
    "currentPrice": 83.44,
    "walletImpact": {
      "currency": "GBP",
      "currentValue": 1268.44,
      "totalCost": 1145.59,
      "unrealizedProfitLoss": 122.85,
      "fxImpact": -15.19
    }
  }
]
```

> The ticker is nested under `instrument`, and P/L under `walletImpact`. Earlier
> versions of this API returned a flat `ticker`/`averagePrice`/`ppl` shape.

---

### `get_orders`

All pending orders.

**Endpoint**: `GET /equity/orders` — rate limit 1 req/5s
**Parameters**: none

```json
[
  {
    "id": 52753330058,
    "strategy": "QUANTITY",
    "type": "LIMIT",
    "ticker": "SPCX_US_EQ",
    "quantity": -17.0592135,
    "filledQuantity": 0,
    "limitPrice": 600,
    "status": "NEW",
    "currency": "GBP",
    "extendedHours": true,
    "initiatedFrom": "IOS",
    "side": "SELL",
    "timeInForce": "GOOD_TILL_CANCEL",
    "createdAt": "2026-06-16T14:19:25.000+03:00",
    "instrument": {
      "ticker": "SPCX_US_EQ",
      "name": "SpaceX",
      "isin": "US84615Q1031",
      "currency": "USD"
    }
  }
]
```

---

### `get_order_by_id`

A single pending order.

**Endpoint**: `GET /equity/orders/{id}` — rate limit 1 req/1s

| Parameter | Type | Required | Description |
|---|---|---|---|
| `orderId` | number | yes | Numeric order ID, e.g. `52753330058` |

Returns one `Order`. Responds 404 if the order is not pending.

---

### `get_transaction_history`

Cash movements: deposits, withdrawals, fees and transfers.

**Endpoint**: `GET /equity/history/transactions` — rate limit 6 req/1m

| Parameter | Type | Required | Description |
|---|---|---|---|
| `cursor` | string | no | Cursor from a previous `nextPagePath` |
| `limit` | number | no | Items per page. Default 20, max 50 |
| `time` | string | no | Return transactions from this ISO 8601 time onward |

```json
{
  "items": [
    {
      "type": "FEE",
      "amount": -6.75,
      "currency": "GBP",
      "reference": "9062a0cc-24a9-4bf3-a350-f21b0dd828b2",
      "dateTime": "2025-12-05T11:15:06.148Z"
    }
  ],
  "nextPagePath": "limit=2&cursor=0ad3949c-...&time=2025-06-13T12:56:56.764Z"
}
```

> `type` is one of `DEPOSIT`, `WITHDRAW`, `FEE`, `TRANSFER`. Note `WITHDRAW`,
> not `WITHDRAWAL`.
>
> This endpoint's `nextPagePath` is a bare query string, unlike the others.

---

### `get_dividends`

Dividend and dividend-equivalent payments.

**Endpoint**: `GET /equity/history/dividends` — rate limit 6 req/1m

| Parameter | Type | Required | Description |
|---|---|---|---|
| `cursor` | string | no | Cursor from a previous `nextPagePath` |
| `limit` | number | no | Items per page. Default 20, max 50 |
| `ticker` | string | no | Filter to a single instrument |

```json
{
  "items": [
    {
      "ticker": "CMCSA_US_EQ",
      "instrument": {
        "ticker": "CMCSA_US_EQ",
        "name": "Comcast",
        "isin": "US20030N1019",
        "currency": "USD"
      },
      "reference": "821e6fb1-2715-4a7e-af27-f7afe63826b7",
      "quantity": 53.49921645,
      "amount": 11.21,
      "currency": "GBP",
      "grossAmountPerShare": 0.33,
      "amountInEuro": 13.14478,
      "paidOn": "2026-07-22T17:21:49.000+03:00",
      "type": "DIVIDEND"
    }
  ],
  "nextPagePath": "/api/v0/equity/history/dividends?limit=2&cursor=201931094"
}
```

> `type` covers far more than `DIVIDEND` — `ORDINARY`, `BONUS`, `CAPITAL_GAINS`,
> `INTEREST`, the various `*_MANUFACTURED_PAYMENT` variants and more. Treat it
> as an open string, not a closed union.

---

### `get_order_history`

Historical orders, each paired with its fill when the order actually executed.

**Endpoint**: `GET /equity/history/orders` — rate limit 6 req/1m

> **`fill` is optional.** History includes orders that never traded: a
> `CANCELLED` or `REJECTED` entry has `filledQuantity: 0` and no `fill` key at
> all. Code that assumes a fill is always present will break on the first
> cancelled order in the page.

| Parameter | Type | Required | Description |
|---|---|---|---|
| `cursor` | string | no | Cursor from a previous `nextPagePath` |
| `limit` | number | no | Items per page. Default 20, max 50 |
| `ticker` | string | no | Filter to a single instrument |

```json
{
  "items": [
    {
      "order": {
        "id": 54816821242,
        "strategy": "VALUE",
        "type": "MARKET",
        "ticker": "LVLU_US_EQ",
        "status": "FILLED",
        "value": -1000,
        "filledValue": -1000,
        "currency": "GBP",
        "side": "SELL",
        "createdAt": "2026-07-27T19:47:13.000Z"
      },
      "fill": {
        "id": 54816822348,
        "quantity": -73.39051626,
        "price": 18.14,
        "type": "TRADE",
        "tradingMethod": "OTC",
        "filledAt": "2026-07-27T19:54:19.000Z",
        "walletImpact": {
          "currency": "GBP",
          "netValue": 1000,
          "realisedProfitLoss": 446.03,
          "fxRate": 1.32930999,
          "taxes": [
            {
              "name": "CURRENCY_CONVERSION_FEE",
              "quantity": -1.5,
              "currency": "GBP",
              "chargedAt": "2026-07-27T19:54:19.534Z"
            }
          ]
        }
      }
    }
  ],
  "nextPagePath": "/api/v0/equity/history/orders?cursor=1785182059545&limit=1"
}
```

A cancelled entry in the same page looks like this — note the absent `fill`:

```json
{
  "order": {
    "id": 52525777232,
    "strategy": "QUANTITY",
    "type": "LIMIT",
    "ticker": "SPCX_US_EQ",
    "quantity": -17.0592135,
    "filledQuantity": 0,
    "limitPrice": 300,
    "status": "CANCELLED",
    "currency": "GBP"
  }
}
```

---

### `get_instruments`

The full tradeable instrument catalogue — 17,000+ entries, several megabytes.

**Endpoint**: `GET /equity/metadata/instruments` — rate limit 1 req/50s
**Parameters**: none

> ⚠️ **This response is large enough to exhaust an assistant's context window**
> (~5.4 MB as of 2026-07-28). The endpoint has no server-side filter or
> pagination, so the tool returns the whole catalogue. Prefer looking a ticker
> up from a position or order, and reach for this only when you genuinely need
> the catalogue. `get_exchanges` is smaller but not small (~327 KB).

```json
[
  {
    "ticker": "STN_US_EQ",
    "type": "STOCK",
    "workingScheduleId": 56,
    "isin": "CA85472N1096",
    "currencyCode": "USD",
    "name": "Stantec",
    "shortName": "STN",
    "maxOpenQuantity": 10339,
    "extendedHours": true,
    "addedOn": "2023-11-02T16:28:13.000+02:00"
  }
]
```

> The field is `shortName`, with a capital N.

---

### `get_exchanges`

Supported exchanges and their upcoming trading sessions. An instrument's
`workingScheduleId` refers to one of these schedules.

**Endpoint**: `GET /equity/metadata/exchanges` — rate limit 1 req/30s
**Parameters**: none

```json
[
  {
    "id": 1,
    "name": "London Stock Exchange",
    "workingSchedules": [
      {
        "id": 56,
        "timeEvents": [
          { "date": "2026-07-28T08:00:00.000+01:00", "type": "OPEN" },
          { "date": "2026-07-28T16:30:00.000+01:00", "type": "CLOSE" }
        ]
      }
    ]
  }
]
```

---

### `place_order` *(requires `TRADING212_ALLOW_WRITES=true`)*

Places an order. `type` selects the endpoint.

**Endpoints**: `POST /equity/orders/market` (50 req/1m),
`/limit`, `/stop`, `/stop_limit` (1 req/2s each)

| Parameter | Type | Required for | Description |
|---|---|---|---|
| `type` | string | all | `MARKET`, `LIMIT`, `STOP`, `STOP_LIMIT` |
| `ticker` | string | all | Instrument ticker, e.g. `AAPL_US_EQ` |
| `quantity` | number | all | **Positive buys, negative sells.** Non-zero |
| `limitPrice` | number | `LIMIT`, `STOP_LIMIT` | Limit price |
| `stopPrice` | number | `STOP`, `STOP_LIMIT` | Trigger price |
| `timeValidity` | string | `LIMIT`, `STOP`, `STOP_LIMIT` | `DAY` or `GOOD_TILL_CANCEL` |
| `extendedHours` | boolean | — | `MARKET` only; allow fills outside regular hours |

Returns the created `Order`.

**Caveats**

- Order side is the sign of `quantity`; there is no side field.
- `timeValidity` is `GOOD_TILL_CANCEL`, never `GTC`.
- Orders execute only in the account's primary currency.
- These endpoints are **not idempotent** in the current beta — a retried request
  can create a duplicate order. This client never retries them automatically.
- A maximum of 50 pending orders per ticker per account.

---

### `cancel_order` *(requires `TRADING212_ALLOW_WRITES=true`)*

**Endpoint**: `DELETE /equity/orders/{id}` — rate limit 50 req/1m

| Parameter | Type | Required | Description |
|---|---|---|---|
| `orderId` | number | yes | Numeric order ID |

Cancellation is not guaranteed if the order is already filling. A success
response means the request was accepted, not that the order is cancelled.

## Type definitions

The authoritative definitions, with their runtime type guards, live in
[`src/types.ts`](../src/types.ts):

| Type | Guard | Used by |
|---|---|---|
| `AccountSummary` | `isAccountSummary` | `get_account_summary` |
| `CashAccount` | `isCashAccount` | `get_account_cash` |
| `Position` | `isPosition` | `get_portfolio_positions` |
| `Order` | `isOrder` | `get_orders`, `get_order_by_id`, `place_order` |
| `Transaction` | `isTransaction` | `get_transaction_history` |
| `Dividend` | `isDividend` | `get_dividends` |
| `HistoricalOrderEntry` | `isHistoricalOrderEntry` | `get_order_history` |
| `Instrument` | `isInstrument` | `get_instruments` |
| `Exchange` | `isExchange` | `get_exchanges` |
| `PaginatedResponse<T>` | `isPaginatedResponse` | all history tools |

Guards assert only the fields the server actually depends on. That is
deliberate: a guard that asserts every documented field rejects every response
the moment Trading 212 renames one, which is exactly how
`get_portfolio_positions` broke previously.

## Error handling

Every tool throws with a message prefixed by what failed, e.g.
`Failed to fetch portfolio positions: …`.

| Status | Meaning | Class |
|---|---|---|
| 400 | Failed validation / bad filter arguments | `ApiError` |
| 401 | Bad API key | `AuthenticationError` |
| 403 | The key lacks the scope the endpoint needs | `AuthenticationError` |
| 404 | Order or pie not found | `ApiError` |
| 408 | Timed out | `ApiError` |
| 429 | Rate limited | `ApiError` |

A 403 names the missing scope — `account`, `portfolio`, `orders:read`,
`orders:execute`, `history:orders`, `history:dividends`,
`history:transactions`, `metadata`, `pies:read`, `pies:write`.

Error messages are scrubbed of any alphanumeric run of 25+ characters before
being surfaced, so credentials are not echoed back through error text.

## Rate limiting

Limits are **per endpoint** and per account — they apply regardless of which key
or IP the request came from.

| Endpoint | Limit |
|---|---|
| `/equity/account/summary` | 1 req/5s |
| `/equity/positions` | 1 req/1s |
| `/equity/orders` | 1 req/5s |
| `/equity/orders/{id}` | 1 req/1s |
| `/equity/orders/market` | 50 req/1m |
| `/equity/orders/{limit,stop,stop_limit}` | 1 req/2s |
| `DELETE /equity/orders/{id}` | 50 req/1m |
| `/equity/history/*` | 6 req/1m |
| `/equity/metadata/exchanges` | 1 req/30s |
| `/equity/metadata/instruments` | 1 req/50s |

Responses carry `x-ratelimit-limit`, `x-ratelimit-period`,
`x-ratelimit-remaining`, `x-ratelimit-reset` and `x-ratelimit-used`.

The client also applies its own global ceiling (`TRADING212_RATE_LIMIT`,
default 50/minute) via Bottleneck. That protects against runaway loops but does
**not** substitute for the per-endpoint limits above — calling
`get_instruments` twice in a minute will still be rejected.

## Pagination

History endpoints use cursor-based pagination. `limit` defaults to 20 and is
capped at 50. Each response carries `nextPagePath`; when it is `null` you have
reached the end.

`nextPagePath` format is inconsistent between endpoints:

- dividends, order history: a full path —
  `/api/v0/equity/history/dividends?limit=2&cursor=201931094`
- transactions: a bare query string —
  `limit=2&cursor=0ad3949c-...&time=2025-06-13T12:56:56.764Z`

Parse the `cursor` out of it and pass it back as the `cursor` parameter:

```ts
function cursorFrom(nextPagePath: string | null | undefined): string | null {
  if (!nextPagePath) return null;
  const query = nextPagePath.includes('?')
    ? nextPagePath.split('?')[1]
    : nextPagePath;
  return new URLSearchParams(query).get('cursor');
}
```

Cursors are opaque: numeric for dividends and order history, a UUID for
transactions. Pass whatever you received back unchanged.

## Not implemented

These are documented by Trading 212 but deliberately not exposed by this
server. Both were re-checked against the spec on 2026-07-28.

| Endpoint | Spec tag | Purpose |
|---|---|---|
| `GET/POST /equity/pies` | `Pies (Deprecated)` | List and create pies |
| `GET/POST/DELETE /equity/pies/{id}` | `Pies (Deprecated)` | Fetch, update, delete a pie |
| `POST /equity/pies/{id}/duplicate` | `Pies (Deprecated)` | Duplicate a pie |
| `GET/POST /equity/history/exports` | `Historical events` | Request and poll CSV report generation |

**Pies are tagged deprecated by Trading 212 itself**, so they are a poor
foundation to build on — check whether a replacement has shipped before adding
them.

**CSV exports are current**, and asynchronous: `POST` returns a `reportId`, then
`GET` is polled until `status` is `Finished`, at which point `downloadLink` is
populated. Mind the rate limits — `POST` is 1 req/30s and `GET` 1 req/1m, so a
tight poll loop will hit 429.

## Related documentation

- [Official Trading 212 API docs](https://docs.trading212.com/api)
- [README](../README.md) — installation and configuration
- [EXAMPLES.md](./EXAMPLES.md) — usage examples
