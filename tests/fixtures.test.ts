// tests/fixtures.test.ts
// Runs every type guard against the captured live payloads.
//
// This is the regression test for the failure that motivated the 2026-07 audit:
// the guards drifted from what the API actually returns, and nothing caught it
// until a tool failed in production. If Trading 212 changes a shape, refresh
// the fixture and this test tells you which guard needs attention.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isCashAccount,
  isPosition,
  isOrder,
  isInstrument,
  isDividend,
  isTransaction,
  isHistoricalOrderEntry,
  isPaginatedResponse,
} from '../src/types.js';
import { SERVER_VERSION } from '../src/version.js';

const here = dirname(fileURLToPath(import.meta.url));
const load = (name: string): any =>
  JSON.parse(readFileSync(join(here, 'live-api-responses', name), 'utf8'));

describe('type guards accept captured live payloads', () => {
  it('accepts the cash account payload', () => {
    expect(isCashAccount(load('equity_account_cash.json'))).toBe(true);
  });

  const arrayFixtures: Array<[string, (v: any) => boolean]> = [
    ['equity_positions.json', isPosition],
    ['equity_orders.json', isOrder],
    ['equity_metadata_instruments.json', isInstrument],
  ];

  for (const [file, guard] of arrayFixtures) {
    it(`accepts every item in ${file}`, () => {
      const items = load(file) as unknown[];
      expect(items.length).toBeGreaterThan(0);
      expect(items.filter((i) => !guard(i))).toEqual([]);
    });
  }

  const pageFixtures: Array<[string, (v: any) => boolean]> = [
    ['equity_history_orders.json', isHistoricalOrderEntry],
    ['equity_history_dividends.json', isDividend],
    ['equity_history_transactions.json', isTransaction],
  ];

  for (const [file, guard] of pageFixtures) {
    it(`accepts every item in the paginated ${file}`, () => {
      const page = load(file);
      expect(isPaginatedResponse(page)).toBe(true);
      expect(page.items.length).toBeGreaterThan(0);
      expect(page.items.filter((i: unknown) => !guard(i))).toEqual([]);
    });
  }
});

describe('fixture coverage', () => {
  it('keeps instrument variety despite the trimmed catalogue', () => {
    // The full 16k catalogue was trimmed to keep it out of git history. The
    // sample must still cover every type and currency the original contained.
    const instruments = load('equity_metadata_instruments.json') as any[];
    expect(new Set(instruments.map((i) => i.type))).toEqual(
      new Set(['STOCK', 'ETF', 'WARRANT']),
    );
    expect(new Set(instruments.map((i) => i.currencyCode)).size).toBe(6);
  });

  it('captures a SELL, which the API encodes as a negative quantity', () => {
    const orders = load('equity_orders.json') as any[];
    const sells = orders.filter((o) => o.quantity < 0);
    expect(sells.length).toBeGreaterThan(0);
    expect(sells[0].side).toBe('SELL');
  });

  it('captures an order-history entry with no fill', () => {
    // A CANCELLED order has no `fill`. Keeping one in the fixture is what
    // stops a future guard from making the fill mandatory again — that broke
    // get_order_history for the whole page.
    const page = load('equity_history_orders.json');
    const unfilled = page.items.filter((i: any) => i.fill == null);
    expect(unfilled.length).toBeGreaterThan(0);
    expect(unfilled[0].order.status).toBe('CANCELLED');
    expect(unfilled[0].order.filledQuantity).toBe(0);
  });
});

describe('server version', () => {
  it('matches the version in package.json', () => {
    const pkg = JSON.parse(
      readFileSync(join(here, '..', 'package.json'), 'utf8'),
    );
    expect(SERVER_VERSION).toBe(pkg.version);
  });
});
