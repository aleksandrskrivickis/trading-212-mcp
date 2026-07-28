# Trading 212 MCP Usage Examples

Practical examples for common use cases with the Trading 212 MCP server.

> **Field reference.** The TypeScript snippets below use the current response
> shapes. In particular a position nests its ticker and its P/L:
>
> ```ts
> position.instrument.ticker              // "CALM_US_EQ"
> position.quantity                       // 20.22241867
> position.averagePricePaid               // 73.37852663
> position.currentPrice                   // 83.44
> position.createdAt                      // "2026-01-13T16:30:02.000+02:00"
> position.walletImpact.currentValue      // 1268.44
> position.walletImpact.totalCost         // 1145.59
> position.walletImpact.unrealizedProfitLoss  // 122.85
> position.walletImpact.fxImpact          // -15.19
> ```
>
> See [API.md](./API.md) for every shape, and [`src/types.ts`](../src/types.ts)
> for the definitions themselves.

## Table of Contents

- [Setup](#setup)
- [Basic Queries](#basic-queries)
- [Portfolio Analysis](#portfolio-analysis)
- [Dividend Tracking](#dividend-tracking)
- [Performance Monitoring](#performance-monitoring)
- [Tax Reporting](#tax-reporting)
- [Advanced Workflows](#advanced-workflows)

## Setup

### Claude Desktop Integration

After configuring the MCP server in Claude Desktop (see [README](../README.md#configuration)), you can interact with your Trading 212 account using natural language.

**Example conversation starters**:
- "What's my current portfolio value?"
- "Show me all positions with losses"
- "How much did I earn in dividends this month?"
- "What's my total return on investment?"

---

## Basic Queries

### Check Account Balance

**Question**: *"What's my current cash balance?"*

**Claude will**:
1. Call the `get_account_summary` tool
2. Parse the response
3. Present formatted results

**Example Output**:
```
Your Trading 212 account has:
- Free cash: £12.72
- Total value: £86,168.30
- Invested: £88,262.67
- Profit/Loss: -£2,107.09 (-2.4%)
- Blocked (pending orders): £0.00
```

---

### View Portfolio Positions

**Question**: *"Show me all my stock positions"*

**Response Format**:
```
You have 71 positions in your portfolio:

Top 5 by value:
1. VUSA (Vanguard S&P 500 ETF) - £8,234.50 (+12.3%)
2. AAPL (Apple Inc.) - £5,120.00 (+8.7%)
3. MSFT (Microsoft Corp.) - £4,890.00 (+15.2%)
...

Total portfolio value: £86,146.00
```

---

### Check Open Orders

**Question**: *"Do I have any pending orders?"*

**If orders exist**:
```
You have 2 pending orders:

1. LIMIT BUY: 10 shares of AAPL @ $150.00
   Status: NEW, Created: 2025-01-15

2. STOP SELL: 5 shares of TSLA @ $220.00
   Status: NEW, Created: 2025-01-14
```

**If no orders**:
```
You have no pending orders.
```

---

## Portfolio Analysis

### Identify Losers

**Question**: *"Which stocks have I lost money on?"*

**Claude analyzes**:
```typescript
positions
  .filter((p) => p.walletImpact.unrealizedProfitLoss < 0)
  .sort(
    (a, b) =>
      a.walletImpact.unrealizedProfitLoss -
      b.walletImpact.unrealizedProfitLoss,
  );
```

**Example Output**:
```
You have losses in 12 positions:

Biggest losses:
1. DASTY (Dassault Aviation) - -£479.59 (-28.9%)
2. BYDDY (BYD Company) - -£262.59 (-17.3%)
3. NIO (NIO Inc.) - -£156.23 (-12.1%)

Total unrealized losses: -£1,234.56
```

---

### Calculate Portfolio Diversification

**Question**: *"What percentage of my portfolio is in tech stocks?"*

**Claude can**:
1. Fetch all positions
2. Filter by sector (based on ticker knowledge)
3. Calculate percentage

**Example Output**:
```
Tech sector allocation:
- AAPL: 6.2% (£5,120)
- MSFT: 5.9% (£4,890)
- GOOGL: 4.1% (£3,400)
- NVDA: 3.8% (£3,150)

Total tech allocation: 20.0% (£16,560)
```

---

### Find Top Performers

**Question**: *"What are my best-performing stocks this year?"*

**Analysis**:
```typescript
// Percentage return = unrealised P/L over cost basis.
const pctReturn = (p: Position) =>
  p.walletImpact.unrealizedProfitLoss / p.walletImpact.totalCost;

positions.sort((a, b) => pctReturn(b) - pctReturn(a));
```

**Example Output**:
```
Top 5 performers:
1. NVDA - +45.2% (£2,450 profit)
2. TSLA - +38.7% (£1,890 profit)
3. MSFT - +28.3% (£1,120 profit)
4. AAPL - +15.6% (£780 profit)
5. GOOGL - +12.4% (£560 profit)
```

---

## Dividend Tracking

### Monthly Dividend Income

**Question**: *"How much did I earn in dividends in January 2025?"*

**Claude will**:
1. Call `get_dividends` with pagination
2. Filter by date range
3. Sum amounts

**Example Output**:
```
Dividends received in January 2025:

Jan 5: O (Realty Income) - £4.27
Jan 12: CALM (Cal-Maine Foods) - £8.45
Jan 20: AAPL (Apple Inc.) - £25.50
Jan 28: MSFT (Microsoft Corp.) - £18.30

Total: £56.52 (7.2% increase vs December)
```

---

### Dividend Growth Analysis

**Question**: *"Which stocks have increased their dividends over time?"*

**Claude can analyze**:
```typescript
// Group dividends by ticker
const byTicker = dividends.reduce((acc, d) => {
  if (!acc[d.ticker]) acc[d.ticker] = [];
  acc[d.ticker].push(d);
  return acc;
}, {});

// Compare recent vs older dividends
for (const ticker in byTicker) {
  const sorted = byTicker[ticker].sort((a, b) => 
    new Date(a.paidOn) - new Date(b.paidOn)
  );
  // Calculate growth...
}
```

**Example Output**:
```
Dividend growth leaders:
1. MSFT - +15% dividend increase (Q1 2025 vs Q1 2024)
2. AAPL - +8% dividend increase
3. O (Realty Income) - Stable (monthly dividends)
```

---

### Dividend Yield Calculation

**Question**: *"What's the dividend yield of my Realty Income (O) position?"*

**Calculation**:
```typescript
// Annual dividends from last 12 months
const annualDividends = dividends
  .filter(d => d.ticker === 'O_US_EQ')
  .filter(d => withinLast12Months(d.paidOn))
  .reduce((sum, d) => sum + d.amount, 0);

// Current position value
const position = portfolio.find(p => p.ticker === 'O_US_EQ');
const positionValue = position.quantity * position.currentPrice;

// Yield
const yield = (annualDividends / positionValue) * 100;
```

**Example Output**:
```
Realty Income (O) dividend analysis:
- Annual dividends (last 12 months): £51.24
- Current position value: £1,234.00
- Dividend yield: 4.15%
- Payment frequency: Monthly
```

---

## Performance Monitoring

### Calculate Total Return

**Question**: *"What's my overall return on investment?"*

**Calculation**:
```typescript
const summary = await client.getAccountSummary();
const { totalCost, unrealizedProfitLoss, realizedProfitLoss } =
  summary.investments;

const unrealizedPct = (unrealizedProfitLoss / totalCost) * 100;
const totalPnl = unrealizedProfitLoss + realizedProfitLoss;
```

**Example Output**:
```
Overall performance:
- Total invested: £88,262.67
- Current value: £86,168.30
- Profit/loss: -£2,107.09
- ROI: -2.39%

Note: This includes unrealized gains/losses and dividends received.
```

---

### Track Realized Gains/Losses

**Question**: *"How much profit have I realized from selling stocks this year?"*

**Claude analyzes order history**:
```typescript
const orderHistory = await get_order_history();
const sellOrders = orderHistory.items
  .filter(oh => oh.order.side === 'SELL')
  .filter(oh => oh.fill.filledAt.startsWith('2025'));

const totalRealizedPL = sellOrders.reduce((sum, oh) =>
  sum + (oh.fill.walletImpact.realisedProfitLoss || 0), 0
);
```

**Example Output**:
```
Realized gains/losses in 2025:

Winning trades:
- NVDA: +£1,250 (sold Jan 15)
- TSLA: +£890 (sold Jan 22)

Losing trades:
- NIO: -£340 (sold Jan 10)

Net realized: +£1,800
```

---

### Monitor Position Changes

**Question**: *"Show me positions I bought in the last 30 days"*

**Analysis**:
```typescript
const thirtyDaysAgo = new Date();
thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

const recentPositions = positions.filter(
  (p) => new Date(p.createdAt) > thirtyDaysAgo,
);
```

**Example Output**:
```
New positions (last 30 days):

Jan 15: CALM (Cal-Maine Foods)
- Quantity: 18.73 shares
- Avg price: £73.38
- Current: £83.44 (+13.7%)

Jan 20: ANGPY (Anglo American)
- Quantity: 86.15 shares
- Avg price: £15.83
- Current: £15.46 (-2.3%)
```

---

## Tax Reporting

### Annual Capital Gains Summary

**Question**: *"Summarize my capital gains for 2024 tax year"*

**Claude will**:
1. Fetch all order history for 2024
2. Filter SELL orders
3. Sum realized gains/losses
4. Organize by short-term vs long-term (if applicable)

**Example Output**:
```
Capital Gains Summary - Tax Year 2024:

Realized gains:
- Short-term: £3,450
- Long-term: £8,920
- Total: £12,370

Trades executed: 47
Total sell value: £125,670

Note: Consult a tax professional for accurate filing.
```

---

### Dividend Income Report

**Question**: *"Generate a dividend income report for 2024"*

**Example Output**:
```
Dividend Income - 2024:

By ticker:
- O (Realty Income): £512.40 (12 payments)
- AAPL (Apple Inc.): £102.00 (4 payments)
- MSFT (Microsoft Corp.): £73.20 (4 payments)
- CALM (Cal-Maine Foods): £33.80 (4 payments)

Total dividend income: £721.40
Average per month: £60.12

Currency breakdown:
- GBP: £521.30
- USD: £200.10 (converted)
```

---

### Transaction History for Reconciliation

**Question**: *"Show me all deposits and withdrawals in 2024"*

**Example Output**:
```
Deposits & Withdrawals - 2024:

Deposits:
- Jan 15: £1,000.00
- Mar 10: £2,500.00
- Jun 5: £1,000.00
- Sep 20: £1,500.00
Total deposits: £6,000.00

Withdrawals:
- Jul 30: -£500.00
Total withdrawals: -£500.00

Net cash flow: +£5,500.00
```

---

## Advanced Workflows

### Rebalancing Analysis

**Question**: *"Calculate how much I need to buy/sell to rebalance my portfolio to 60% stocks, 40% bonds"*

**Complex workflow**:
1. Get current positions
2. Categorize by asset class
3. Calculate current allocation
4. Determine target allocation
5. Compute required trades

**Example Output**:
```
Current allocation:
- Stocks: 85% (£73,123)
- Bonds: 15% (£12,877)

Target allocation:
- Stocks: 60% (£51,701)
- Bonds: 40% (£34,467)

Required rebalancing:
- SELL stocks: £21,422 worth
- BUY bonds: £21,590 worth

Suggested trades:
- Sell partial positions in: NVDA, TSLA, AAPL
- Buy more: VGOV, GOVT (bond ETFs)
```

---

### Sector Rotation Strategy

**Question**: *"Which sectors are overrepresented in my portfolio compared to the S&P 500?"*

**Analysis**:
1. Categorize holdings by sector
2. Calculate sector weights
3. Compare to S&P 500 benchmark

**Example Output**:
```
Sector allocation vs S&P 500:

Overweight:
- Technology: 35% (you) vs 28% (S&P 500) - +7%
- Consumer Discretionary: 18% vs 10% - +8%

Underweight:
- Healthcare: 5% vs 13% - -8%
- Financials: 8% vs 13% - -5%

Consider rebalancing to reduce concentration risk.
```

---

### Cost Basis Analysis

**Question**: *"What's my average cost basis for Apple (AAPL)?"*

**Calculation from order history**:
```typescript
const appleBuys = orderHistory.items
  .filter(oh => oh.order.ticker === 'AAPL_US_EQ')
  .filter(oh => oh.order.side === 'BUY');

const totalShares = appleBuys.reduce((sum, oh) => 
  sum + oh.fill.quantity, 0);

const totalCost = appleBuys.reduce((sum, oh) =>
  sum + oh.fill.walletImpact.netValue, 0);

const avgCostBasis = Math.abs(totalCost) / totalShares;
```

**Example Output**:
```
Apple (AAPL) cost basis:

Total shares purchased: 100
Total cost: £15,000
Average cost per share: £150.00

Current price: £165.00
Unrealized gain: £1,500 (+10%)
```

---

### Automated Portfolio Reports

**Workflow**: *"Generate a weekly portfolio summary every Monday"*

**Setup** (requires external automation):
1. Use cron job or automation tool
2. Call MCP server via API
3. Generate report
4. Email/notify user

**Report template**:
```
Weekly Portfolio Summary - Feb 12, 2026

Performance:
- Total value: £86,168.30 (+1.2% vs last week)
- Top gainer: NVDA (+8.5%)
- Top loser: NIO (-4.2%)

Dividends this week:
- O (Realty Income): £4.27

Action items:
- Review underperforming positions
- Consider rebalancing (tech overweight)
```

---

## Best Practices

### 1. Caching Responses

For frequently accessed data (like instruments list), cache locally:

```typescript
// Cache instruments for 24 hours
let instrumentsCache: Instrument[] | null = null;
let cacheExpiry: Date | null = null;

async function getInstrumentsCached(): Promise<Instrument[]> {
  if (instrumentsCache && cacheExpiry && new Date() < cacheExpiry) {
    return instrumentsCache;
  }

  instrumentsCache = await get_instruments();
  cacheExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
  return instrumentsCache;
}
```

---

### 2. Error Handling

Always handle potential API errors:

```typescript
try {
  const summary = await client.getAccountSummary();
  console.log(`Available to trade: £${summary.cash.availableToTrade}`);
} catch (error) {
  // Errors are Trading212Error subclasses carrying the HTTP status.
  if (error instanceof AuthenticationError) {
    if (error.statusCode === 403) {
      console.error('Key is valid but lacks the scope this endpoint needs.');
    } else {
      console.error(
        'Authentication failed. Check TRADING212_API_KEY and ' +
          'TRADING212_API_SECRET — both are required, and the key is not ' +
          'accepted on its own.',
      );
    }
  } else if (error instanceof ApiError && error.statusCode === 429) {
    console.error('Rate limit hit. Limits are per endpoint; wait and retry.');
  } else {
    console.error('Unexpected error:', error);
  }
}
```

---

### 3. Pagination Best Practices

Fetch all pages efficiently:

```typescript
async function fetchAllPages<T>(
  fetcher: (cursor?: string) => Promise<PaginatedResponse<T>>
): Promise<T[]> {
  const allItems: T[] = [];
  let cursor: string | undefined;

  do {
    const response = await fetcher(cursor);
    allItems.push(...response.items);
    cursor = response.nextPagePath?.split('cursor=')[1];

    // Rate limiting: wait between requests
    if (cursor) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  } while (cursor);

  return allItems;
}
```

---

## Related Documentation

- [Main README](../README.md)
- [API Reference](./API.md)
- [Trading 212 Official API Docs](https://t212public-api-docs.redoc.ly/)

---

**Last Updated**: 2026-02-13 (Iteration 10)
