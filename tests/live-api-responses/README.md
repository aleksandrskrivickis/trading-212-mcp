# Live API response fixtures

Sample payloads used instead of hitting the real Trading 212 API in unit tests.

Provenance, so future readers know how far to trust each file:

| File | Endpoint | Captured | Notes |
|---|---|---|---|
| `equity_account_cash.json` | `GET /equity/account/cash` | 2026-02-13, re-verified 2026-07-27 | Legacy path — still served, no longer in the published API description. |
| `equity_positions.json` | `GET /equity/positions` | 2026-07-27 | Trimmed to two representative holdings (one gain, one loss). Field names match the live response; the balances are from the captured account. |
| `equity_orders.json` | `GET /equity/orders` | 2026-07-27 | One live pending order. Note the negative `quantity` — that is how a SELL is expressed. |
| `equity_history_orders.json` | `GET /equity/history/orders` | 2026-02-13 | `{order, fill}` pairs. Shape re-verified live 2026-07-27. |
| `equity_history_dividends.json` | `GET /equity/history/dividends` | 2026-02-13 | Shape re-verified live 2026-07-27. |
| `equity_history_transactions.json` | `GET /equity/history/transactions` | 2026-02-13 | Shape re-verified live 2026-07-27. |
| `equity_metadata_instruments.json` | `GET /equity/metadata/instruments` | 2026-02-13 | **Trimmed sample**, see below. |

No fixture exists for `GET /equity/account/summary` yet — add one the first time
that endpoint is exercised against a real account rather than inventing values.

## About the instruments fixture

The original capture was the full 16,563-instrument catalogue at roughly 5 MB —
96% of the repository. Nothing in the test suite reads more than a handful of
rows, so it was trimmed to 16 instruments before the first commit rather than
committing 5 MB into permanent git history.

The sample retains complete variety coverage of the original: all three
instrument `type` values present in the catalogue (`STOCK`, `ETF`, `WARRANT`)
and all six `currencyCode` values (including the `GBX` pence quoting that trips
up naive currency handling).

To restore the full catalogue, re-fetch it — it is public reference data:

```bash
npm run build && node -e "
  import('./dist/client.js').then(async ({ Trading212Client }) => {
    const c = new Trading212Client();
    const { writeFileSync } = await import('node:fs');
    writeFileSync(
      'tests/live-api-responses/equity_metadata_instruments.json',
      JSON.stringify(await c.getInstruments(), null, 2),
    );
    await c.close();
  })"
```

Mind the rate limit on that endpoint: 1 request per 50 seconds.
