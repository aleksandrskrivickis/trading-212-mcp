# CLAUDE.md

Orientation file for Claude (and future contributors). The user-facing docs live
in `README.md` and `docs/`. Everything below is the internal state of the
project — keep it short.

## What this is

A stdio MCP server that exposes a Trading 212 brokerage account to AI
assistants. Read-only by default; write tools are opt-in.

```
Claude  ─stdio JSON-RPC─▶  src/index.ts  ─HTTPS─▶  Trading 212 API
                              │
                              ├─ src/tools/*.ts      (tool definitions + dispatch)
                              ├─ src/client.ts        (axios + Bottleneck rate limiter)
                              ├─ src/validation.ts    (Zod schemas)
                              ├─ src/types.ts          (response types + type guards)
                              └─ src/config.ts         (env loading)
```

## Dev commands

```bash
npm install
npm run build       # tsc → dist/
npm start           # node dist/index.js (stdio)
npm test            # vitest run (102 tests)
npm run typecheck   # tsc --noEmit over src/ and tests/
npm run dev         # run from source via ts-node's ESM loader
npm run smoke       # read-only live check (needs credentials)
```

The `.bin/*` shims are broken on this checkout — `npx tsc` and `ts-node` both
fail with `Cannot find module './util'`. `package.json` therefore calls tsc and
vitest through their `node_modules` entrypoints, and `dev` goes through
`node --loader ts-node/esm`. That loader prints an `ExperimentalWarning`; it is
expected and harmless.

`npm run typecheck` runs twice: once for `src/` (the build program) and once
for `tsconfig.test.json`, which adds `tests/`. The base `tsconfig.json` pins
`rootDir` to `src/` so tests never land in `dist/`, which means they are not
typechecked by the build — that second pass is what catches errors in test
fixtures.

## Configuration

All env vars are loaded by `dotenv` from `.env`; see `.env.example`. Required:
`TRADING212_API_KEY` **and** `TRADING212_API_SECRET` — both, always. Optional
defaults in parens.

| Variable                  | Purpose                                                       |
|---------------------------|---------------------------------------------------------------|
| `TRADING212_API_KEY`      | **Required.** API key (no `Basic`/`Bearer` prefix).           |
| `TRADING212_API_SECRET`   | **Required.** API secret. Sent as HTTP Basic with the key.    |
| `TRADING212_BASE_URL`     | Demo: `https://demo.trading212.com/api/v0`. Live: `https://live.trading212.com/api/v0`. (live) |
| `TRADING212_TIMEOUT`      | Request timeout in ms. (10000)                                |
| `TRADING212_RATE_LIMIT`   | Requests per minute, 1–100. (50)                              |
| `TRADING212_ALLOW_WRITES` | `"true"` to expose `place_order` & `cancel_order`. (false)    |

## Authentication

**HTTP Basic, and only HTTP Basic**: `Authorization: Basic
base64(API_KEY:API_SECRET)`. See https://docs.trading212.com/api —
"Authentication".

Both `TRADING212_API_KEY` and `TRADING212_API_SECRET` are **required**. The key
is not accepted on its own. `getConfig()` throws when the secret is missing so
a half-configured server fails at startup with a clear message, instead of
401ing on the first request in a way that looks like a bad key.

There is no single-key fallback. Don't add one back:

> Two earlier revisions of this file got this wrong in opposite directions —
> first claiming Basic auth "was never accepted", then claiming a raw-key
> fallback still worked. Neither was true. Basic with both halves is the only
> scheme.

## Tools wired in `src/index.ts`

Read tools (always exposed):

- `get_account_summary` → `GET /equity/account/summary`
- `get_account_cash` → `GET /equity/account/cash` (legacy, undocumented, still served)
- `get_portfolio_positions` → `GET /equity/positions` (optional `ticker` filter)
- `get_orders` → `GET /equity/orders`
- `get_order_by_id` → `GET /equity/orders/{id}`
- `get_transaction_history` → `GET /equity/history/transactions` (paginated)
- `get_dividends` → `GET /equity/history/dividends` (paginated)
- `get_order_history` → `GET /equity/history/orders` (paginated)
- `get_instruments` → `GET /equity/metadata/instruments` (16k+ entries — large response)
- `get_exchanges` → `GET /equity/metadata/exchanges`

Write tools (only when `TRADING212_ALLOW_WRITES=true`):

- `place_order` → `POST /equity/orders/{market,limit,stop,stop_limit}`
- `cancel_order` → `DELETE /equity/orders/{id}`

The write gate is enforced in three places: the tool list omits them, the
dispatcher in `index.ts` refuses them, and `client.ts` throws a final
`Trading212Error` if they're somehow invoked. Don't remove any layer without
removing all of them.

## Documented but not implemented

Both are in the official spec (checked 2026-07-28) — deliberate gaps, not
oversights:

- **Pies** — `GET/POST /equity/pies`, `GET/POST/DELETE /equity/pies/{id}`,
  `POST /equity/pies/{id}/duplicate`. Trading 212 tags these
  **`Pies (Deprecated)`** in the spec, so don't build on them without checking
  whether a replacement has landed.
- **CSV exports** — `GET/POST /equity/history/exports`, tagged
  `Historical events` and *not* deprecated. Asynchronous: `POST` returns a
  `reportId`, then `GET` is polled until `status` is `Finished` and
  `downloadLink` is populated. `POST` is rate limited to 1 req/30s and `GET` to
  1 req/1m, so a naive poll loop will hit 429.

## Project conventions

- Each tool file in `src/tools/` exports `<name>Tool` (the schema) and
  `execute<Name>` (the runner). Add a switch case in `src/index.ts` for any new
  tool.
- All response shapes in `src/types.ts` have a matching `is<Type>` type guard.
  Any new endpoint should add both, and the client should validate against the
  guard before returning.
- **Type guards are gates, not schemas.** Assert only the handful of fields you
  actually need. A previous revision asserted every documented field on
  `Position`; when Trading 212 renamed those fields the guard rejected every
  live response and `get_portfolio_positions` failed outright. Extra or missing
  optional fields must pass.
- `client.ts` funnels requests through `get`/`getArray`/`getPaginated` helpers.
  Use them rather than hand-rolling another axios call and validation block.
- Use `errorMessage(error)` from `src/tools/shared.ts` to extract messages from
  `unknown` errors — don't reach into `error.message` directly.
- Validation goes through Zod (`src/validation.ts`). `PlaceOrderSchema` is a
  discriminated union on order `type`; add a variant rather than piling
  `superRefine` cross-checks onto one object.
- `src/types.ts` keeps a deprecated `AccountInfo` interface and `isAccountInfo`
  guard purely for back-compat with the existing test suite. Don't delete them
  without updating `tests/types.test.ts`.

## Trading 212 API gotchas

- **Order side is the sign of `quantity`.** Positive buys, negative sells.
  There is no `side` field on the request, and `quantity` must never be
  validated as positive-only.
- **`timeValidity` is `DAY` or `GOOD_TILL_CANCEL`.** Not `GTC` — that value is
  rejected.
- **There is no `POST /equity/orders`.** Each order type has its own endpoint
  (`/market`, `/limit`, `/stop`, `/stop_limit`). Order-placement endpoints are
  **not idempotent** in the current beta, so never auto-retry a failed order.
- **Tickers carry an exchange suffix** (`AAPL_US_EQ`), so any ticker pattern
  must allow underscores and more than 10 characters.
- No real-time quotes endpoint exists. Prices are only available on
  `getPositions()` (held positions) and `getInstruments()` (reference data). The
  earlier `get_market_data` tool was deleted because of this.
- Pagination is cursor-based: `limit` defaults to 20 and is **capped at 50**.
  `nextPagePath` carries the next `cursor`. Its format is inconsistent —
  dividends and order history return a full path
  (`/api/v0/equity/history/dividends?limit=2&cursor=201931094`) while
  transactions return a bare query string (`limit=2&cursor=...&time=...`).
- Rate limits are **per endpoint**, and much tighter than the global 50/min
  ceiling: instruments 1 req/50s, exchanges 1 req/30s, account summary 1 req/5s,
  history endpoints 6 req/1m. Responses carry `x-ratelimit-*` headers.
- Only Invest and Stocks ISA accounts are supported, and orders execute only in
  the account's primary currency.
- Live API responses captured for testing are in
  `tests/live-api-responses/*.json` (see the README there for provenance) —
  use these as fixtures rather than hitting the real API in unit tests.

## Don't commit

- `.env` (gitignored) — contains the live API key. `.env.example` is the
  template to edit instead.
- `dist/`, `iterations/`, `.DS_Store`, `.smbdelete*` — all gitignored.

## Testing

`npm test` runs four suites (102 tests):

- `tests/types.test.ts` — type guards, unit-level.
- `tests/validation.test.ts` — order-placement input rules (ticker format,
  quantity sign, `GOOD_TILL_CANCEL`, per-type required prices, pagination caps).
- `tests/client.test.ts` — request construction against a mocked axios: auth
  header, endpoint routing per order type, per-endpoint filters. No live calls
  and no real orders.
- `tests/fixtures.test.ts` — every guard against every captured payload in
  `tests/live-api-responses/`. **This is the regression test for the whole
  2026-07 breakage**: guards silently drifting from real responses. Refresh a
  fixture and this suite tells you which guard needs updating.

There is still no coverage for the MCP dispatcher in `index.ts`. If you add a
new endpoint, add a fixture and let `fixtures.test.ts` pick it up.

For a read-only check against a real account:

```bash
npm run build && node scripts/smoke-test.mjs
```

For an end-to-end stdio check that needs no network. Both credentials must be
present even though they are never used — the server refuses to construct a
client from a key alone, so a key-only invocation exits before serving:

```bash
TRADING212_API_KEY=dummykey1234567890 TRADING212_API_SECRET=dummysecret sh -c '{ printf "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"smoke\",\"version\":\"1\"}}}\n{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/list\"}\n"; sleep 0.5; } | node dist/index.js'
```
