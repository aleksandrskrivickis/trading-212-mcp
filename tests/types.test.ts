// tests/types.test.ts
// Comprehensive unit tests for type guard functions
// Testing all type guards in src/types.ts with valid, invalid, and edge cases

import { describe, it, expect } from 'vitest';
import {
  isCashAccount,
  isPosition,
  isOrder,
  isTransaction,
  isDividend,
  isHistoricalOrderEntry,
  isPaginatedResponse,
  isAccountInfo,
  type CashAccount,
  type Position,
  type Order,
  type Transaction,
  type Dividend,
  type HistoricalOrderEntry,
  type PaginatedResponse,
  type AccountInfo,
} from '../src/types.js';

describe('Type Guards - Trading 212 API', () => {
  describe('isCashAccount', () => {
    it('validates correct CashAccount structure from live API', () => {
      const validCash: CashAccount = {
        free: 12.72,
        total: 86168.3,
        ppl: -2107.09,
        result: 39300.3,
        invested: 88262.67,
        pieCash: 0,
        blocked: 0,
      };
      expect(isCashAccount(validCash)).toBe(true);
    });

    it('rejects CashAccount missing required fields', () => {
      const missingFree = {
        total: 1000,
        ppl: 100,
        result: 500,
        invested: 900,
        pieCash: 0,
        blocked: 0,
      };
      expect(isCashAccount(missingFree)).toBe(false);
    });

    it('rejects CashAccount with wrong data types', () => {
      const wrongTypes = {
        free: '12.72', // string instead of number
        total: 86168.3,
        ppl: -2107.09,
        result: 39300.3,
        invested: 88262.67,
        pieCash: 0,
        blocked: 0,
      };
      expect(isCashAccount(wrongTypes)).toBe(false);
    });

    it('rejects null and undefined', () => {
      expect(isCashAccount(null)).toBe(false);
      expect(isCashAccount(undefined)).toBe(false);
    });

    it('rejects non-objects', () => {
      expect(isCashAccount(42)).toBe(false);
      expect(isCashAccount('string')).toBe(false);
      expect(isCashAccount([])).toBe(false);
    });

    it('handles negative values correctly', () => {
      const negativePpl: CashAccount = {
        free: 100,
        total: 500,
        ppl: -50,
        result: 450,
        invested: 450,
        pieCash: 0,
        blocked: 0,
      };
      expect(isCashAccount(negativePpl)).toBe(true);
    });

    it('handles zero values correctly', () => {
      const allZeros: CashAccount = {
        free: 0,
        total: 0,
        ppl: 0,
        result: 0,
        invested: 0,
        pieCash: 0,
        blocked: 0,
      };
      expect(isCashAccount(allZeros)).toBe(true);
    });
  });

  describe('isPosition', () => {
    it('validates correct Position structure from live API', () => {
      const validPosition: Position = {
        instrument: {
          ticker: 'CALM_US_EQ',
          name: 'Cal-Maine Foods',
          isin: 'US1280302027',
          currency: 'USD',
        },
        createdAt: '2026-01-13T16:30:02.000+02:00',
        quantity: 20.22241867,
        quantityAvailableForTrading: 20.22241867,
        quantityInPies: 18.73136547,
        averagePricePaid: 73.37852663,
        currentPrice: 83.44,
        walletImpact: {
          currency: 'GBP',
          currentValue: 1268.44,
          fxImpact: -15.19,
          totalCost: 1145.59,
          unrealizedProfitLoss: 122.85,
        },
      };
      expect(isPosition(validPosition)).toBe(true);
    });

    it('rejects the pre-2026 Position shape', () => {
      // The old shape had a top-level ticker/averagePrice/ppl and no
      // `instrument` object. The live API stopped returning it, which is what
      // broke get_portfolio_positions.
      const legacyPosition = {
        ticker: 'CALM_US_EQ',
        quantity: 18.73136547,
        averagePrice: 73.37852663,
        currentPrice: 83.44,
        ppl: 122.85,
        initialFillDate: '2026-01-13T16:30:02.000+02:00',
      };
      expect(isPosition(legacyPosition)).toBe(false);
    });

    it('rejects Position missing the instrument object', () => {
      const missingInstrument = {
        quantity: 10,
        currentPrice: 160,
        averagePricePaid: 150,
      };
      expect(isPosition(missingInstrument)).toBe(false);
    });

    it('accepts a position that omits price fields', () => {
      // Only instrument.ticker and quantity are load-bearing.
      const priceless = {
        instrument: { ticker: 'AAPL_US_EQ', name: 'Apple', isin: 'x', currency: 'USD' },
        quantity: 10,
      };
      expect(isPosition(priceless)).toBe(true);
    });

    it('rejects Position whose instrument has no ticker', () => {
      const noTicker = {
        instrument: { name: 'Apple', isin: 'US0378331005', currency: 'USD' },
        quantity: 10,
        currentPrice: 160,
      };
      expect(isPosition(noTicker)).toBe(false);
    });

    it('rejects Position with wrong data types', () => {
      const wrongTypes = {
        instrument: { ticker: 'AAPL_US_EQ' },
        quantity: '10', // string instead of number
        currentPrice: 160,
      };
      expect(isPosition(wrongTypes)).toBe(false);
    });

    it('accepts a position at a loss', () => {
      const lossPosition = {
        instrument: { ticker: 'DASTY_US_EQ', name: 'Dassault', isin: 'x', currency: 'USD' },
        createdAt: '2025-06-09T22:18:31.000+03:00',
        quantity: 53.37013993,
        quantityAvailableForTrading: 53.37013993,
        quantityInPies: 0,
        averagePricePaid: 32.88186994,
        currentPrice: 21.1,
        walletImpact: {
          currency: 'GBP',
          currentValue: 846.7,
          fxImpact: -19.02,
          totalCost: 1326.29,
          unrealizedProfitLoss: -479.59,
        },
      };
      expect(isPosition(lossPosition)).toBe(true);
    });

    it('tolerates unknown extra fields', () => {
      // Guards must not reject payloads that gain new fields, or the next
      // API revision breaks every caller again.
      const withExtras = {
        instrument: { ticker: 'AAPL_US_EQ', name: 'Apple', isin: 'x', currency: 'USD' },
        quantity: 10,
        currentPrice: 160,
        someFutureField: 'whatever',
      };
      expect(isPosition(withExtras)).toBe(true);
    });
  });

  describe('isOrder', () => {
    it('validates a live LIMIT sell order', () => {
      // Captured from GET /equity/orders on 2026-07-27. Note the negative
      // quantity (SELL), `createdAt`, and timeInForce GOOD_TILL_CANCEL.
      const limitOrder: Order = {
        id: 52753330058,
        strategy: 'QUANTITY',
        type: 'LIMIT',
        ticker: 'SPCX_US_EQ',
        quantity: -17.0592135,
        filledQuantity: 0,
        limitPrice: 600,
        status: 'NEW',
        currency: 'GBP',
        extendedHours: true,
        initiatedFrom: 'IOS',
        side: 'SELL',
        timeInForce: 'GOOD_TILL_CANCEL',
        createdAt: '2026-06-16T14:19:25.000+03:00',
        instrument: {
          ticker: 'SPCX_US_EQ',
          name: 'SpaceX',
          isin: 'US84615Q1031',
          currency: 'USD',
        },
      };
      expect(isOrder(limitOrder)).toBe(true);
    });

    it('validates MARKET order structure', () => {
      const marketOrder: Order = {
        id: 789012,
        type: 'MARKET',
        quantity: 5,
        filledQuantity: 5,
        filledValue: 800,
        ticker: 'TSLA_US_EQ',
        status: 'FILLED',
        side: 'BUY',
        strategy: 'QUANTITY',
        createdAt: '2025-01-16T11:30:00Z',
      };
      expect(isOrder(marketOrder)).toBe(true);
    });

    it('validates a VALUE-strategy order with no quantity', () => {
      // Value orders carry `value`/`filledValue` and omit `quantity`.
      const valueOrder: Order = {
        id: 54816821242,
        strategy: 'VALUE',
        type: 'MARKET',
        ticker: 'LVLU_US_EQ',
        status: 'FILLED',
        value: -1000,
        filledValue: -1000,
        currency: 'GBP',
        side: 'SELL',
        createdAt: '2026-07-27T19:47:13.000Z',
      };
      expect(isOrder(valueOrder)).toBe(true);
    });

    it('validates STOP order structure', () => {
      const stopOrder: Order = {
        id: 345678,
        type: 'STOP',
        stopPrice: 140,
        quantity: 20,
        filledQuantity: 0,
        ticker: 'GOOGL_US_EQ',
        status: 'NEW',
        strategy: 'QUANTITY',
        timeInForce: 'DAY',
        createdAt: '2025-01-17T14:00:00Z',
      };
      expect(isOrder(stopOrder)).toBe(true);
    });

    it('validates STOP_LIMIT order structure', () => {
      const stopLimitOrder: Order = {
        id: 901234,
        type: 'STOP_LIMIT',
        stopPrice: 140,
        limitPrice: 138,
        quantity: 15,
        filledQuantity: 0,
        ticker: 'MSFT_US_EQ',
        status: 'NEW',
        strategy: 'QUANTITY',
        timeInForce: 'GOOD_TILL_CANCEL',
        createdAt: '2025-01-18T09:30:00Z',
      };
      expect(isOrder(stopLimitOrder)).toBe(true);
    });

    it('rejects invalid order type', () => {
      const invalidType = {
        id: 123,
        type: 'INVALID_TYPE',
        quantity: 10,
        filledQuantity: 0,
        filledValue: 0,
        ticker: 'AAPL_US_EQ',
        status: 'NEW',
      };
      expect(isOrder(invalidType)).toBe(false);
    });

    it('rejects order with string ID (must be number)', () => {
      const stringId = {
        id: '123456',
        type: 'LIMIT',
        limitPrice: 150.5,
        quantity: 10,
        ticker: 'AAPL_US_EQ',
        status: 'NEW',
        strategy: 'QUANTITY',
        createdAt: '2025-01-15T10:00:00Z',
      };
      expect(isOrder(stringId)).toBe(false);
    });

    it('rejects order missing required fields', () => {
      const missingFields = {
        id: 123,
        type: 'MARKET',
        quantity: 10,
        // missing ticker and status
      };
      expect(isOrder(missingFields)).toBe(false);
    });
  });

  describe('isTransaction', () => {
    it('validates DEPOSIT transaction', () => {
      const deposit: Transaction = {
        type: 'DEPOSIT',
        amount: 1000,
        currency: 'GBP',
        reference: 'TXN-12345',
        dateTime: '2025-01-10T12:00:00Z',
      };
      expect(isTransaction(deposit)).toBe(true);
    });

    it('validates WITHDRAW transaction', () => {
      // The API spells this WITHDRAW, not WITHDRAWAL.
      const withdrawal: Transaction = {
        type: 'WITHDRAW',
        amount: -500,
        currency: 'USD',
        reference: 'TXN-67890',
        dateTime: '2025-01-11T14:30:00Z',
      };
      expect(isTransaction(withdrawal)).toBe(true);
    });

    it('validates FEE transaction', () => {
      const fee: Transaction = {
        type: 'FEE',
        amount: -2.5,
        currency: 'EUR',
        reference: 'FEE-001',
        dateTime: '2025-01-12T09:00:00Z',
      };
      expect(isTransaction(fee)).toBe(true);
    });

    it('validates TRANSFER transaction', () => {
      const transfer: Transaction = {
        type: 'TRANSFER',
        amount: 0.5,
        currency: 'GBP',
        reference: 'TRF-2025-01',
        dateTime: '2025-01-31T23:59:59Z',
      };
      expect(isTransaction(transfer)).toBe(true);
    });

    it('rejects transaction missing required fields', () => {
      const missingFields = {
        type: 'DEPOSIT',
        amount: 1000,
        // missing currency, reference, dateTime
      };
      expect(isTransaction(missingFields)).toBe(false);
    });

    it('rejects transaction with wrong data types', () => {
      const wrongTypes = {
        type: 'DEPOSIT',
        amount: '1000', // string instead of number
        currency: 'GBP',
        reference: 'TXN-12345',
        dateTime: '2025-01-10T12:00:00Z',
      };
      expect(isTransaction(wrongTypes)).toBe(false);
    });
  });

  describe('isDividend', () => {
    it('validates complete Dividend structure', () => {
      const dividend: Dividend = {
        ticker: 'AAPL_US_EQ',
        instrument: {
          ticker: 'AAPL_US_EQ',
          name: 'Apple Inc.',
          isin: 'US0378331005',
          currency: 'USD',
        },
        reference: 'DIV-2025-Q1',
        quantity: 10,
        amount: 25.5,
        currency: 'USD',
        grossAmountPerShare: 2.55,
        amountInEuro: 23.2,
        paidOn: '2025-02-15T00:00:00Z',
        type: 'DIVIDEND',
      };
      expect(isDividend(dividend)).toBe(true);
    });

    it('rejects dividend missing nested instrument object', () => {
      const missingInstrument = {
        ticker: 'AAPL_US_EQ',
        reference: 'DIV-2025-Q1',
        quantity: 10,
        amount: 25.5,
        currency: 'USD',
        paidOn: '2025-02-15T00:00:00Z',
      };
      expect(isDividend(missingInstrument)).toBe(false);
    });

    it('rejects dividend with wrong data types', () => {
      const wrongTypes = {
        ticker: 'AAPL_US_EQ',
        instrument: {
          ticker: 'AAPL_US_EQ',
          name: 'Apple Inc.',
          isin: 'US0378331005',
          currency: 'USD',
        },
        reference: 'DIV-2025-Q1',
        quantity: '10', // string instead of number
        amount: 25.5,
        currency: 'USD',
        paidOn: '2025-02-15T00:00:00Z',
        type: 'DIVIDEND',
      };
      expect(isDividend(wrongTypes)).toBe(false);
    });

    it('validates type check requires "DIVIDEND" type field', () => {
      // Note: The type guard checks obj.type === 'DIVIDEND'
      // So let's test with the type field
      const withType = {
        ticker: 'AAPL_US_EQ',
        instrument: {
          ticker: 'AAPL_US_EQ',
          name: 'Apple Inc.',
          isin: 'US0378331005',
          currency: 'USD',
        },
        reference: 'DIV-2025-Q1',
        quantity: 10,
        amount: 25.5,
        currency: 'USD',
        paidOn: '2025-02-15T00:00:00Z',
        type: 'DIVIDEND',
      };
      expect(isDividend(withType)).toBe(true);

      const withoutType = {
        ticker: 'AAPL_US_EQ',
        instrument: {
          ticker: 'AAPL_US_EQ',
          name: 'Apple Inc.',
          isin: 'US0378331005',
          currency: 'USD',
        },
        reference: 'DIV-2025-Q1',
        quantity: 10,
        amount: 25.5,
        currency: 'USD',
        paidOn: '2025-02-15T00:00:00Z',
      };
      expect(isDividend(withoutType)).toBe(false);
    });
  });

  describe('isHistoricalOrderEntry', () => {
    it('validates correct HistoricalOrderEntry structure', () => {
      const historicalOrderFill: HistoricalOrderEntry = {
        order: {
          id: 123456,
          strategy: 'QUANTITY',
          type: 'MARKET',
          ticker: 'AAPL_US_EQ',
          status: 'FILLED',
          value: 1500,
          filledValue: 1500,
          currency: 'USD',
          extendedHours: false,
          initiatedFrom: 'WEB',
          side: 'BUY',
          createdAt: '2025-01-15T10:00:00Z',
          instrument: {
            ticker: 'AAPL_US_EQ',
            name: 'Apple Inc.',
            isin: 'US0378331005',
            currency: 'USD',
          },
        },
        fill: {
          id: 789012,
          quantity: 10,
          price: 150,
          type: 'TRADE',
          tradingMethod: 'OTC',
          filledAt: '2025-01-15T10:00:05Z',
          walletImpact: {
            currency: 'USD',
            netValue: -1500,
            realisedProfitLoss: 0,
            fxRate: 1.0,
            taxes: [],
          },
        },
      };
      expect(isHistoricalOrderEntry(historicalOrderFill)).toBe(true);
    });

    it('rejects HistoricalOrderEntry missing order object', () => {
      const missingOrder = {
        fill: {
          id: 789012,
          quantity: 10,
          price: 150,
        },
      };
      expect(isHistoricalOrderEntry(missingOrder)).toBe(false);
    });

    it('accepts a CANCELLED order, which has no fill at all', () => {
      // Captured from GET /equity/history/orders on 2026-07-28. An order that
      // never executed carries filledQuantity: 0 and no `fill` key. Requiring
      // a fill here rejected the entry and, because the guard runs over the
      // whole page, took every other order down with it.
      const cancelledOrder: HistoricalOrderEntry = {
        order: {
          id: 52525777232,
          strategy: 'QUANTITY',
          type: 'LIMIT',
          ticker: 'SPCX_US_EQ',
          quantity: -17.0592135,
          filledQuantity: 0,
          limitPrice: 300,
          status: 'CANCELLED',
          currency: 'GBP',
        },
      };
      expect(isHistoricalOrderEntry(cancelledOrder)).toBe(true);
    });

    it('accepts an entry whose fill is explicitly null', () => {
      const nullFill = {
        order: { id: 123456, ticker: 'AAPL_US_EQ', status: 'REJECTED' },
        fill: null,
      };
      expect(isHistoricalOrderEntry(nullFill)).toBe(true);
    });

    it('still rejects a malformed fill when one is present', () => {
      // Optional is not the same as unchecked — a present fill must be usable.
      const brokenFill = {
        order: { id: 123456, ticker: 'AAPL_US_EQ' },
        fill: { id: 'not-a-number', quantity: 10 },
      };
      expect(isHistoricalOrderEntry(brokenFill)).toBe(false);
    });

    it('rejects HistoricalOrderEntry with incomplete nested objects', () => {
      const incompleteNested = {
        order: {
          id: 123456,
          // missing ticker
        },
        fill: {
          id: 789012,
          // missing quantity
        },
      };
      expect(isHistoricalOrderEntry(incompleteNested)).toBe(false);
    });

    it('validates SELL side order', () => {
      const sellOrder: HistoricalOrderEntry = {
        order: {
          id: 234567,
          strategy: 'QUANTITY',
          type: 'LIMIT',
          ticker: 'TSLA_US_EQ',
          status: 'FILLED',
          value: 2000,
          filledValue: 2000,
          currency: 'USD',
          extendedHours: true,
          initiatedFrom: 'ANDROID',
          side: 'SELL',
          createdAt: '2025-01-16T14:00:00Z',
          instrument: {
            ticker: 'TSLA_US_EQ',
            name: 'Tesla Inc.',
            isin: 'US88160R1014',
            currency: 'USD',
          },
        },
        fill: {
          id: 890123,
          quantity: 10,
          price: 200,
          type: 'TRADE',
          tradingMethod: 'TOTV',
          filledAt: '2025-01-16T14:00:10Z',
          walletImpact: {
            currency: 'USD',
            netValue: 1998,
            realisedProfitLoss: 500,
            fxRate: 1.0,
            taxes: [
              {
                name: 'Transaction Fee',
                quantity: 2,
                currency: 'USD',
                chargedAt: '2025-01-16T14:00:10Z',
              },
            ],
          },
        },
      };
      expect(isHistoricalOrderEntry(sellOrder)).toBe(true);
    });
  });

  describe('isPaginatedResponse', () => {
    it('validates PaginatedResponse with items and nextPagePath', () => {
      const withNextPage: PaginatedResponse<any> = {
        items: [{ id: 1 }, { id: 2 }],
        nextPagePath: '/api/v0/equity/history/orders?cursor=abc123',
      };
      expect(isPaginatedResponse(withNextPage)).toBe(true);
    });

    it('validates PaginatedResponse with items only (last page)', () => {
      const lastPage: PaginatedResponse<any> = {
        items: [{ id: 3 }, { id: 4 }],
      };
      expect(isPaginatedResponse(lastPage)).toBe(true);
    });

    it('validates empty items array', () => {
      const emptyPage: PaginatedResponse<any> = {
        items: [],
      };
      expect(isPaginatedResponse(emptyPage)).toBe(true);
    });

    it('rejects PaginatedResponse missing items array', () => {
      const missingItems = {
        nextPagePath: '/api/v0/equity/history/orders?cursor=abc123',
      };
      expect(isPaginatedResponse(missingItems)).toBe(false);
    });

    it('rejects PaginatedResponse with non-array items', () => {
      const nonArrayItems = {
        items: 'not an array',
        nextPagePath: '/path',
      };
      expect(isPaginatedResponse(nonArrayItems)).toBe(false);
    });

    it('rejects PaginatedResponse with non-string nextPagePath', () => {
      const wrongNextPageType = {
        items: [{ id: 1 }],
        nextPagePath: 123, // number instead of string
      };
      expect(isPaginatedResponse(wrongNextPageType)).toBe(false);
    });

    it('validates PaginatedResponse with typed items', () => {
      interface Item {
        id: number;
        name: string;
      }
      const typedResponse: PaginatedResponse<Item> = {
        items: [
          { id: 1, name: 'Item 1' },
          { id: 2, name: 'Item 2' },
        ],
        nextPagePath: '/next',
      };
      expect(isPaginatedResponse<Item>(typedResponse)).toBe(true);
    });
  });

  describe('isAccountInfo (deprecated)', () => {
    it('validates deprecated AccountInfo structure', () => {
      const accountInfo: AccountInfo = {
        id: 'account-123',
        cash: {
          free: 1000,
          total: 5000,
          ppl: 500,
          result: 5500,
          interest: 10,
          commission: 5,
        },
      };
      expect(isAccountInfo(accountInfo)).toBe(true);
    });

    it('rejects AccountInfo missing nested cash object', () => {
      const missingCash = {
        id: 'account-123',
      };
      expect(isAccountInfo(missingCash)).toBe(false);
    });

    it('rejects AccountInfo with incomplete cash object', () => {
      const incompleteCash = {
        id: 'account-123',
        cash: {
          free: 1000,
          total: 5000,
          // missing ppl, result, interest, commission
        },
      };
      expect(isAccountInfo(incompleteCash)).toBe(false);
    });

    it('rejects AccountInfo with wrong data types in cash', () => {
      const wrongTypes = {
        id: 'account-123',
        cash: {
          free: '1000', // string instead of number
          total: 5000,
          ppl: 500,
          result: 5500,
          interest: 10,
          commission: 5,
        },
      };
      expect(isAccountInfo(wrongTypes)).toBe(false);
    });

    it('rejects AccountInfo with non-string id', () => {
      const numberId = {
        id: 123, // number instead of string
        cash: {
          free: 1000,
          total: 5000,
          ppl: 500,
          result: 5500,
          interest: 10,
          commission: 5,
        },
      };
      expect(isAccountInfo(numberId)).toBe(false);
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('all type guards reject null', () => {
      expect(isCashAccount(null)).toBe(false);
      expect(isPosition(null)).toBe(false);
      expect(isOrder(null)).toBe(false);
      expect(isTransaction(null)).toBe(false);
      expect(isDividend(null)).toBe(false);
      expect(isHistoricalOrderEntry(null)).toBe(false);
      expect(isPaginatedResponse(null)).toBe(false);
      expect(isAccountInfo(null)).toBe(false);
    });

    it('all type guards reject undefined', () => {
      expect(isCashAccount(undefined)).toBe(false);
      expect(isPosition(undefined)).toBe(false);
      expect(isOrder(undefined)).toBe(false);
      expect(isTransaction(undefined)).toBe(false);
      expect(isDividend(undefined)).toBe(false);
      expect(isHistoricalOrderEntry(undefined)).toBe(false);
      expect(isPaginatedResponse(undefined)).toBe(false);
      expect(isAccountInfo(undefined)).toBe(false);
    });

    it('all type guards reject primitive types', () => {
      const primitives = [42, 'string', true, Symbol('test')];
      primitives.forEach((primitive) => {
        expect(isCashAccount(primitive)).toBe(false);
        expect(isPosition(primitive)).toBe(false);
        expect(isOrder(primitive)).toBe(false);
        expect(isTransaction(primitive)).toBe(false);
        expect(isDividend(primitive)).toBe(false);
        expect(isHistoricalOrderEntry(primitive)).toBe(false);
        expect(isPaginatedResponse(primitive)).toBe(false);
        expect(isAccountInfo(primitive)).toBe(false);
      });
    });

    it('all type guards reject arrays', () => {
      const arr = [1, 2, 3];
      expect(isCashAccount(arr)).toBe(false);
      expect(isPosition(arr)).toBe(false);
      expect(isOrder(arr)).toBe(false);
      expect(isTransaction(arr)).toBe(false);
      expect(isDividend(arr)).toBe(false);
      expect(isHistoricalOrderEntry(arr)).toBe(false);
      // Note: isPaginatedResponse might accept arrays if they have 'items' property
      expect(isAccountInfo(arr)).toBe(false);
    });
  });
});
