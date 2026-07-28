// tests/validation.test.ts
// Covers the input rules that guard order placement. Every case here maps to
// a real defect found when auditing the implementation against
// https://docs.trading212.com/api on 2026-07-27.

import { describe, it, expect } from 'vitest';
import {
  TickerSchema,
  QuantitySchema,
  OrderIdSchema,
  PlaceOrderSchema,
  PaginationSchema,
  validateInput,
} from '../src/validation.js';

describe('TickerSchema', () => {
  it('accepts real Trading 212 tickers', () => {
    // The previous ^[A-Z0-9]{1,10}$ rule rejected all of these, which made
    // place_order unusable: every real ticker carries an exchange suffix.
    for (const ticker of [
      'AAPL_US_EQ',
      'CMCSA_US_EQ',
      'SPCX_US_EQ',
      'VOD_EQ',
      'BRK.B_US_EQ',
    ]) {
      expect(() => validateInput(TickerSchema, ticker)).not.toThrow();
    }
  });

  it('rejects empty and over-long tickers', () => {
    expect(() => validateInput(TickerSchema, '')).toThrow(/Invalid ticker/);
    expect(() => validateInput(TickerSchema, 'A'.repeat(31))).toThrow(
      /Invalid ticker/,
    );
  });

  it('rejects tickers containing separators or whitespace', () => {
    for (const bad of ['AAPL US EQ', 'AAPL/US', 'AAPL;DROP']) {
      expect(() => validateInput(TickerSchema, bad)).toThrow(/Invalid ticker/);
    }
  });
});

describe('QuantitySchema', () => {
  it('accepts a negative quantity, which is how the API expresses a SELL', () => {
    expect(validateInput(QuantitySchema, -17.0592135)).toBe(-17.0592135);
  });

  it('accepts a positive quantity (BUY)', () => {
    expect(validateInput(QuantitySchema, 10)).toBe(10);
  });

  it('rejects zero', () => {
    expect(() => validateInput(QuantitySchema, 0)).toThrow(/non-zero/);
  });

  it('rejects non-finite values', () => {
    expect(() => validateInput(QuantitySchema, Infinity)).toThrow(/finite/);
    expect(() => validateInput(QuantitySchema, NaN)).toThrow();
  });
});

describe('OrderIdSchema', () => {
  it('accepts a 64-bit order id', () => {
    expect(validateInput(OrderIdSchema, 52753330058)).toBe(52753330058);
  });

  it('rejects strings, negatives and fractions', () => {
    expect(() => validateInput(OrderIdSchema, '52753330058' as never)).toThrow();
    expect(() => validateInput(OrderIdSchema, -1)).toThrow(/positive/);
    expect(() => validateInput(OrderIdSchema, 1.5)).toThrow(/integer/);
  });
});

describe('PlaceOrderSchema', () => {
  it('accepts a MARKET buy', () => {
    const parsed = validateInput(PlaceOrderSchema, {
      type: 'MARKET',
      ticker: 'AAPL_US_EQ',
      quantity: 1,
    });
    expect(parsed).toMatchObject({ type: 'MARKET', quantity: 1 });
  });

  it('accepts a LIMIT sell with a negative quantity', () => {
    const parsed = validateInput(PlaceOrderSchema, {
      type: 'LIMIT',
      ticker: 'SPCX_US_EQ',
      quantity: -17.0592135,
      limitPrice: 600,
      timeValidity: 'GOOD_TILL_CANCEL',
    });
    expect(parsed).toMatchObject({ quantity: -17.0592135, limitPrice: 600 });
  });

  it('rejects GTC — the API spells it GOOD_TILL_CANCEL', () => {
    expect(() =>
      validateInput(PlaceOrderSchema, {
        type: 'LIMIT',
        ticker: 'AAPL_US_EQ',
        quantity: 1,
        limitPrice: 100,
        timeValidity: 'GTC',
      }),
    ).toThrow(/timeValidity/);
  });

  it('rejects a LIMIT order with no limitPrice', () => {
    expect(() =>
      validateInput(PlaceOrderSchema, {
        type: 'LIMIT',
        ticker: 'AAPL_US_EQ',
        quantity: 1,
        timeValidity: 'DAY',
      }),
    ).toThrow(/limitPrice/);
  });

  it('rejects a STOP order with no stopPrice', () => {
    expect(() =>
      validateInput(PlaceOrderSchema, {
        type: 'STOP',
        ticker: 'AAPL_US_EQ',
        quantity: 1,
        timeValidity: 'DAY',
      }),
    ).toThrow(/stopPrice/);
  });

  it('requires both prices on a STOP_LIMIT order', () => {
    expect(() =>
      validateInput(PlaceOrderSchema, {
        type: 'STOP_LIMIT',
        ticker: 'AAPL_US_EQ',
        quantity: 1,
        stopPrice: 140,
        timeValidity: 'DAY',
      }),
    ).toThrow(/limitPrice/);
  });

  it('accepts a fully specified STOP_LIMIT order', () => {
    expect(() =>
      validateInput(PlaceOrderSchema, {
        type: 'STOP_LIMIT',
        ticker: 'MSFT_US_EQ',
        quantity: -15,
        stopPrice: 140,
        limitPrice: 138,
        timeValidity: 'DAY',
      }),
    ).not.toThrow();
  });

  it('strips price fields that a MARKET order must not send', () => {
    const parsed = validateInput(PlaceOrderSchema, {
      type: 'MARKET',
      ticker: 'AAPL_US_EQ',
      quantity: 1,
      limitPrice: 100,
    } as never);
    expect(parsed).not.toHaveProperty('limitPrice');
  });

  it('rejects an unknown order type', () => {
    expect(() =>
      validateInput(PlaceOrderSchema, {
        type: 'TRAILING_STOP',
        ticker: 'AAPL_US_EQ',
        quantity: 1,
      } as never),
    ).toThrow();
  });

  it('rejects a zero-quantity order', () => {
    expect(() =>
      validateInput(PlaceOrderSchema, {
        type: 'MARKET',
        ticker: 'AAPL_US_EQ',
        quantity: 0,
      }),
    ).toThrow(/non-zero/);
  });
});

describe('PaginationSchema', () => {
  it('accepts an empty object', () => {
    expect(validateInput(PaginationSchema, {})).toEqual({});
  });

  it('accepts string and numeric cursors', () => {
    // Transactions return a UUID cursor, dividends/orders return a numeric one.
    expect(validateInput(PaginationSchema, { cursor: 'a-b-c' }).cursor).toBe(
      'a-b-c',
    );
    expect(validateInput(PaginationSchema, { cursor: 201931094 }).cursor).toBe(
      201931094,
    );
  });

  it('enforces the documented limit ceiling of 50', () => {
    expect(() => validateInput(PaginationSchema, { limit: 51 })).toThrow(
      /must not exceed 50/,
    );
    expect(() => validateInput(PaginationSchema, { limit: 0 })).toThrow(
      /at least 1/,
    );
    expect(() => validateInput(PaginationSchema, { limit: 50 })).not.toThrow();
  });
});
