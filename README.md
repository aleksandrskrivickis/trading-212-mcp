# Trading 212 MCP Server

[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue)](https://www.typescriptlang.org/)
[![Node](https://img.shields.io/badge/Node-20.0-green)](https://nodejs.org/)
[![MCP](https://img.shields.io/badge/MCP-0.5.0-orange)](https://modelcontextprotocol.io/)
[![Tests](https://img.shields.io/badge/Tests-90%20Passing-brightgreen)](#testing)

A Model Context Protocol (MCP) server that gives AI assistants like Claude
access to a Trading 212 investment account. Query positions, balances, orders,
dividends and transaction history in natural language.

**Read-only by default.** Order placement and cancellation are compiled in but
disabled unless you explicitly opt in — see [Security & safety](#-security--safety).

## ✨ Features

- **🔒 Read-only by default** — write tools are hidden and refused unless `TRADING212_ALLOW_WRITES=true`
- **✅ Type-safe** — full TypeScript coverage, with runtime type guards on every response
- **🧪 Tested** — 90 unit tests covering type guards, order validation and request construction
- **📊 Broad coverage** — account summary, positions, orders, dividends, transactions, instruments, exchanges
- **⏱️ Rate limited** — a configurable client-side limiter in front of Trading 212's per-endpoint limits
- **🤖 MCP compatible** — works with Claude Desktop and other MCP clients

## 📋 Table of contents

- [Installation](#-installation)
- [Configuration](#-configuration)
- [Available tools](#-available-tools)
- [Usage examples](#-usage-examples)
- [Development](#-development)
- [Testing](#-testing)
- [Security & safety](#-security--safety)
- [Troubleshooting](#-troubleshooting)
- [License](#-license)

## 🚀 Installation

### Prerequisites

- **Node.js** 20.0 or higher
- A **Trading 212** Invest or Stocks ISA account (the API supports no other account types)
- A **Trading 212 API key pair** — generate one in the Trading 212 app; see
  [How to get your Trading 212 API key](https://helpcentre.trading212.com/hc/en-us/articles/14584770928157-Trading-212-API-key)

### Steps

```bash
git clone https://github.com/yourusername/trading-212-mcp.git
cd trading-212-mcp
npm install
cp .env.example .env   # then edit .env and add your credentials
npm run build
npm start
```

## ⚙️ Configuration

### Environment variables

`.env.example` documents every option. The essentials:

```bash
TRADING212_API_KEY=your_api_key
TRADING212_API_SECRET=your_api_secret

# Paper trading while you develop; switch to live when you're ready.
TRADING212_BASE_URL=https://demo.trading212.com/api/v0
```

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `TRADING212_API_KEY` | yes | — | API key, with no `Basic`/`Bearer` prefix |
| `TRADING212_API_SECRET` | yes | — | API secret; sent as HTTP Basic alongside the key |
| `TRADING212_BASE_URL` | no | `https://live.trading212.com/api/v0` | Use `https://demo.trading212.com/api/v0` for paper trading |
| `TRADING212_TIMEOUT` | no | `10000` | Request timeout in ms (1000–60000) |
| `TRADING212_RATE_LIMIT` | no | `50` | Client-side ceiling on requests per minute (1–100) |
| `TRADING212_ALLOW_WRITES` | no | `false` | `"true"` exposes `place_order` and `cancel_order` |

### Authentication

Trading 212 authenticates with **HTTP Basic**: the `Authorization` header is
`Basic base64(API_KEY:API_SECRET)`. Set both variables and the client builds
that header for you.

**Both halves are required.** The API key is not accepted on its own, so the
server refuses to start without a secret rather than failing later with a 401
that looks like a bad key:

```
Trading 212 MCP server failed to start: TRADING212_API_SECRET environment
variable is required. Trading 212 authenticates with an API key and secret pair
sent as HTTP Basic; the key cannot be used on its own.
```

Generate both halves together in the Trading 212 app — see
[How to get your Trading 212 API key](https://helpcentre.trading212.com/hc/en-us/articles/14584770928157-Trading-212-API-key).

### MCP client configuration (Claude Desktop)

**macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%\Claude\claude_desktop_config.json`
**Linux**: `~/.config/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "trading212": {
      "command": "node",
      "args": ["/absolute/path/to/trading-212-mcp/dist/index.js"],
      "env": {
        "TRADING212_API_KEY": "your_api_key",
        "TRADING212_API_SECRET": "your_api_secret"
      }
    }
  }
}
```

Restart your MCP client after changing the configuration — and after every
`npm run build`, since the server process loads `dist/` at startup.

## 🛠️ Available tools

### Read tools (always available)

| Tool | Endpoint | Notes |
|---|---|---|
| `get_account_summary` | `GET /equity/account/summary` | Cash breakdown, investment totals, account currency |
| `get_account_cash` | `GET /equity/account/cash` | **Deprecated** — legacy path, still served but no longer documented |
| `get_portfolio_positions` | `GET /equity/positions` | Optional `ticker` filter |
| `get_orders` | `GET /equity/orders` | All pending orders |
| `get_order_by_id` | `GET /equity/orders/{id}` | Takes `orderId` |
| `get_transaction_history` | `GET /equity/history/transactions` | Paginated; `cursor`, `limit`, `time` |
| `get_dividends` | `GET /equity/history/dividends` | Paginated; `cursor`, `limit`, `ticker` |
| `get_order_history` | `GET /equity/history/orders` | Paginated; `cursor`, `limit`, `ticker` |
| `get_instruments` | `GET /equity/metadata/instruments` | 16,000+ entries — large response |
| `get_exchanges` | `GET /equity/metadata/exchanges` | Exchanges and their trading schedules |

### Write tools (only when `TRADING212_ALLOW_WRITES=true`)

| Tool | Endpoint |
|---|---|
| `place_order` | `POST /equity/orders/{market,limit,stop,stop_limit}` |
| `cancel_order` | `DELETE /equity/orders/{id}` |

`place_order` takes a `type` of `MARKET`, `LIMIT`, `STOP` or `STOP_LIMIT` and
routes to the matching endpoint. Required fields per type:

| Type | Required | Optional |
|---|---|---|
| `MARKET` | `ticker`, `quantity` | `extendedHours` |
| `LIMIT` | `ticker`, `quantity`, `limitPrice`, `timeValidity` | — |
| `STOP` | `ticker`, `quantity`, `stopPrice`, `timeValidity` | — |
| `STOP_LIMIT` | `ticker`, `quantity`, `stopPrice`, `limitPrice`, `timeValidity` | — |

> **Order side is the sign of `quantity`.** A positive quantity buys, a
> negative quantity sells. There is no separate side field.
>
> `timeValidity` is `DAY` or `GOOD_TILL_CANCEL` — not `GTC`.

## 💡 Usage examples

### With an MCP client

> "What's my current cash balance?"
> "Show me my portfolio positions, sorted by unrealised P/L."
> "How much did I receive in dividends over the last year?"
> "Which of my pending orders are sells?"
> "Is the London Stock Exchange open right now?"

### Programmatic use

```ts
import { Trading212Client } from './dist/client.js';

const client = new Trading212Client();

const summary = await client.getAccountSummary();
console.log(`${summary.totalValue} ${summary.currency}`);

const positions = await client.getPositions();
for (const p of positions) {
  console.log(
    p.instrument.ticker,
    p.quantity,
    p.walletImpact.unrealizedProfitLoss,
  );
}

// Pagination: follow the cursor until nextPagePath is null.
let page = await client.getDividends({ limit: 50 });
const all = [...page.items];
while (page.nextPagePath) {
  const cursor = new URLSearchParams(
    page.nextPagePath.split('?')[1] ?? page.nextPagePath,
  ).get('cursor');
  if (!cursor) break;
  page = await client.getDividends({ limit: 50, cursor });
  all.push(...page.items);
}

await client.close();
```

Response shapes and type guards live in [`src/types.ts`](./src/types.ts).

## 🔧 Development

### Project structure

```
trading-212-mcp/
├── src/
│   ├── index.ts            # MCP server entry point and tool dispatch
│   ├── client.ts           # Trading 212 API client (axios + rate limiter)
│   ├── client-instance.ts  # Shared singleton client
│   ├── config.ts           # Environment loading and validation
│   ├── types.ts            # Response types and runtime type guards
│   ├── validation.ts       # Zod input schemas
│   ├── errors.ts           # Error classes
│   └── tools/              # One module per tool group
├── tests/
│   ├── types.test.ts       # Type guard tests
│   ├── validation.test.ts  # Order/pagination input rules
│   ├── client.test.ts      # Request construction (mocked axios)
│   └── live-api-responses/ # Captured API responses used as fixtures
├── docs/
│   ├── API.md              # Tool reference
│   └── EXAMPLES.md         # Additional usage examples
└── scripts/
    └── smoke-test.mjs      # Read-only live check
```

### Build

```bash
npm run build    # Compile TypeScript to dist/
npm run dev      # Run from source via ts-node
```

## 🧪 Testing

```bash
npm test                # Run all suites
npm run typecheck       # Typecheck src/ and tests/
npm run test:watch      # Watch mode
npm run test:coverage   # Coverage report
```

102 tests across four suites: type guards, order-placement input rules, request
construction against a mocked axios, and every guard replayed against the
captured live payloads in `tests/live-api-responses/`. None of them touch the
network, and none place orders.

To check the read endpoints against a real account:

```bash
npm run build && node scripts/smoke-test.mjs
```

That script calls read endpoints only.

## 🔐 Security & safety

### Read-only by default

Out of the box this server can only read. `place_order` and `cancel_order` are
gated three ways: they are omitted from the tool list, refused by the
dispatcher, and refused again inside the API client.

Setting `TRADING212_ALLOW_WRITES=true` lets an AI assistant **place and cancel
real orders against the account the key belongs to**. Before enabling it:

- Point `TRADING212_BASE_URL` at the demo environment first and rehearse there.
- Prefer an API key scoped to the permissions you actually need — the API
  supports per-scope keys (`portfolio`, `orders:read`, `orders:execute`, …).
- Note that order endpoints are **not idempotent** in the current beta: a retried
  request can create a duplicate order. This client never auto-retries them.

### API key safety

- Never commit `.env` — it is gitignored, and `.env.example` is the template.
- Restrict your key to specific IP addresses in Trading 212's settings if you can.
- Rotate keys periodically and revoke any key that has been exposed.

## 🐛 Troubleshooting

**"Authentication failed"** — check the key and secret, confirm you're pointed
at the right environment (demo vs live), and confirm the key carries the scope
the endpoint needs. A 403 names the missing scope.

**"Rate limit exceeded"** — limits are per endpoint and tighter than the global
ceiling: instruments is 1 request/50s, exchanges 1/30s, account summary 1/5s,
history endpoints 6/minute. The error reports when the limit resets.

**"Unexpected … structure from API"** — Trading 212 changed a response shape.
Compare the live payload against the type guard in `src/types.ts`; guards are
meant to assert only the few fields the server actually depends on.

**Client not picking up changes** — rebuild (`npm run build`) *and* restart the
MCP client. The server process loads `dist/` once at startup.

**"Connection timeout"** — raise `TRADING212_TIMEOUT`, then check connectivity
and Trading 212's status.

## 📚 API reference

- Official docs: [docs.trading212.com/api](https://docs.trading212.com/api)
- This server's tool reference: [docs/API.md](./docs/API.md)
- More examples: [docs/EXAMPLES.md](./docs/EXAMPLES.md)

## 📝 Contributing

1. Fork the repository and create a feature branch.
2. Make your changes and add tests.
3. Run `npm test` and `npm run build`.
4. Open a pull request.

Conventions for contributors are documented in [CLAUDE.md](./CLAUDE.md).

## 📄 License

MIT — see [LICENSE](./LICENSE).

---

**Note**: This project is not affiliated with or endorsed by Trading 212. The
Trading 212 API is in beta and its shapes can change. Use at your own risk, and
always verify data before acting on it. Nothing here is financial advice.
