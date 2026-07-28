// Read-only smoke test of Trading212Client against the live API.
//
// Exercises every read endpoint the server exposes and prints a short preview
// of each response, so schema drift shows up immediately. Never places or
// cancels an order — no write method is called from this script.
//
// Usage (both credentials are required — the key is not valid on its own):
//   npm run build
//   TRADING212_API_KEY=... TRADING212_API_SECRET=... node scripts/smoke-test.mjs
//
// Point TRADING212_BASE_URL at https://demo.trading212.com/api/v0 to run it
// against paper trading.
//
// Note the per-endpoint rate limits: instruments is 1 req/50s and exchanges
// 1 req/30s, so a full run is paced by the client's rate limiter.

import { Trading212Client } from '../dist/client.js';

const client = new Trading212Client();

let passed = 0;
let failed = 0;

async function run(label, fn) {
  const t0 = Date.now();
  try {
    const res = await fn();
    const ms = Date.now() - t0;
    const preview = Array.isArray(res)
      ? `array(len=${res.length})${
          res[0] ? ' first=' + JSON.stringify(res[0]).slice(0, 220) : ''
        }`
      : JSON.stringify(res).slice(0, 320);
    console.log(`✅ ${label} (${ms}ms): ${preview}`);
    passed++;
  } catch (err) {
    const ms = Date.now() - t0;
    console.log(
      `❌ ${label} (${ms}ms): ${err?.constructor?.name}: ${err.message}`,
    );
    failed++;
  }
}

console.log('Base URL:', process.env.TRADING212_BASE_URL || '(default: live)');
// Always Basic — the client throws during construction without both halves,
// so reaching this line at all proves a key/secret pair was supplied.
console.log('Auth: HTTP Basic (key + secret)');
console.log('Writes enabled:', client.writesEnabled);
console.log('');

// Read-only endpoints only.
const checks = [
  ['getAccountSummary  GET /equity/account/summary', () => client.getAccountSummary()],
  ['getCash (legacy)   GET /equity/account/cash', () => client.getCash()],
  ['getPositions       GET /equity/positions', () => client.getPositions()],
  ['getOrders          GET /equity/orders', () => client.getOrders()],
  ['getTransactions    GET /equity/history/transactions', () => client.getTransactionHistory({ limit: 5 })],
  ['getDividends       GET /equity/history/dividends', () => client.getDividends({ limit: 5 })],
  ['getOrderHistory    GET /equity/history/orders', () => client.getOrderHistory({ limit: 5 })],
  ['getExchanges       GET /equity/metadata/exchanges', () => client.getExchanges()],
  ['getInstruments     GET /equity/metadata/instruments', () => client.getInstruments()],
];

for (const [label, fn] of checks) {
  await run(label, fn);
}

console.log('');
console.log(`${passed} passed, ${failed} failed`);
await client.close();
process.exit(failed > 0 ? 1 : 0);
