// tests/client.test.ts
// Verifies request construction — endpoint paths, request bodies and auth —
// against a mocked axios. No live calls and no real orders are placed.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';

vi.mock('axios');

/** Captures the axios instance the client builds so we can assert on it. */
function mockAxios() {
  const instance = {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn().mockResolvedValue({ data: '' }),
    interceptors: { response: { use: vi.fn() } },
  };
  (axios.create as unknown as ReturnType<typeof vi.fn>) = vi.fn(() => instance);
  return instance;
}

const BASE_ENV = {
  TRADING212_API_KEY: 'testkey1234567890',
  TRADING212_API_SECRET: 'testsecret',
  TRADING212_BASE_URL: 'https://demo.trading212.com/api/v0',
  TRADING212_ALLOW_WRITES: 'true',
  // Highest allowed value, to keep the real rate limiter from pacing the suite.
  TRADING212_RATE_LIMIT: '100',
};

async function freshClient(env: Record<string, string> = {}) {
  Object.assign(process.env, BASE_ENV, env);
  vi.resetModules();
  const { Trading212Client } = await import('../src/client.js');
  return new Trading212Client();
}

describe('Trading212Client authentication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sends HTTP Basic built from the key and secret', async () => {
    const instance = mockAxios();
    await freshClient();

    const cfg = (axios.create as any).mock.calls[0][0];
    const expected =
      'Basic ' +
      Buffer.from('testkey1234567890:testsecret').toString('base64');
    expect(cfg.headers.Authorization).toBe(expected);
    expect(instance.interceptors.response.use).toHaveBeenCalled();
  });

  it('refuses to start without a secret', async () => {
    // The API key is not accepted on its own, so a key-only config must fail
    // at construction rather than 401 on the first request.
    mockAxios();
    await expect(freshClient({ TRADING212_API_SECRET: '' })).rejects.toThrow(
      /TRADING212_API_SECRET/,
    );
  });

  it('never sends a bare key as the Authorization header', async () => {
    mockAxios();
    await freshClient();

    const cfg = (axios.create as any).mock.calls[0][0];
    expect(cfg.headers.Authorization).not.toBe('testkey1234567890');
    expect(cfg.headers.Authorization).toMatch(/^Basic /);
  });

  it('rejects a secret containing whitespace', async () => {
    // A trailing newline from a copy-paste would otherwise corrupt the header.
    mockAxios();
    await expect(
      freshClient({ TRADING212_API_SECRET: 'has space' }),
    ).rejects.toThrow(/whitespace/);
  });

  it('refuses a constructor override of only one credential', async () => {
    // Overriding just the key would pair it with the environment's secret,
    // mixing halves of two different key pairs.
    mockAxios();
    Object.assign(process.env, BASE_ENV);
    vi.resetModules();
    const { Trading212Client } = await import('../src/client.js');

    expect(() => new Trading212Client('otherkey1234567890')).toThrow(
      /both apiKey and apiSecret, or neither/,
    );
    expect(() => new Trading212Client(undefined, 'othersecret')).toThrow(
      /both apiKey and apiSecret, or neither/,
    );
    expect(
      () => new Trading212Client('otherkey1234567890', 'othersecret'),
    ).not.toThrow();
  });

  it('builds the header from the constructor pair, not the environment', async () => {
    mockAxios();
    Object.assign(process.env, BASE_ENV);
    vi.resetModules();
    const { Trading212Client } = await import('../src/client.js');

    new Trading212Client('otherkey1234567890', 'othersecret');

    const cfg = (axios.create as any).mock.calls[0][0];
    expect(cfg.headers.Authorization).toBe(
      'Basic ' +
        Buffer.from('otherkey1234567890:othersecret').toString('base64'),
    );
  });
});

describe('Trading212Client order placement routing', () => {
  const okOrder = {
    id: 1,
    ticker: 'AAPL_US_EQ',
    status: 'NEW',
    type: 'MARKET',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('posts a MARKET order to /equity/orders/market', async () => {
    const instance = mockAxios();
    instance.post.mockResolvedValue({ data: { ...okOrder, type: 'MARKET' } });
    const client = await freshClient();

    await client.placeOrder({
      type: 'MARKET',
      ticker: 'AAPL_US_EQ',
      quantity: 1,
      extendedHours: true,
    });

    const [path, body] = instance.post.mock.calls[0];
    expect(path).toBe('/equity/orders/market');
    // `type` is routing information, not part of the request body.
    expect(body).toEqual({
      ticker: 'AAPL_US_EQ',
      quantity: 1,
      extendedHours: true,
    });
  });

  it('posts a LIMIT order to /equity/orders/limit', async () => {
    const instance = mockAxios();
    instance.post.mockResolvedValue({ data: { ...okOrder, type: 'LIMIT' } });
    const client = await freshClient();

    await client.placeOrder({
      type: 'LIMIT',
      ticker: 'SPCX_US_EQ',
      quantity: -17.0592135,
      limitPrice: 600,
      timeValidity: 'GOOD_TILL_CANCEL',
    });

    const [path, body] = instance.post.mock.calls[0];
    expect(path).toBe('/equity/orders/limit');
    expect(body).toEqual({
      ticker: 'SPCX_US_EQ',
      quantity: -17.0592135,
      limitPrice: 600,
      timeValidity: 'GOOD_TILL_CANCEL',
    });
  });

  it('posts a STOP order to /equity/orders/stop', async () => {
    const instance = mockAxios();
    instance.post.mockResolvedValue({ data: { ...okOrder, type: 'STOP' } });
    const client = await freshClient();

    await client.placeOrder({
      type: 'STOP',
      ticker: 'AAPL_US_EQ',
      quantity: -5,
      stopPrice: 140,
      timeValidity: 'DAY',
    });

    expect(instance.post.mock.calls[0][0]).toBe('/equity/orders/stop');
  });

  it('posts a STOP_LIMIT order to /equity/orders/stop_limit', async () => {
    const instance = mockAxios();
    instance.post.mockResolvedValue({
      data: { ...okOrder, type: 'STOP_LIMIT' },
    });
    const client = await freshClient();

    await client.placeOrder({
      type: 'STOP_LIMIT',
      ticker: 'MSFT_US_EQ',
      quantity: 15,
      stopPrice: 140,
      limitPrice: 138,
      timeValidity: 'DAY',
    });

    expect(instance.post.mock.calls[0][0]).toBe('/equity/orders/stop_limit');
  });

  it('never posts to the bare /equity/orders path', async () => {
    const instance = mockAxios();
    instance.post.mockResolvedValue({ data: okOrder });
    const client = await freshClient();

    await client.placeOrder({
      type: 'MARKET',
      ticker: 'AAPL_US_EQ',
      quantity: 1,
    });

    // POST /equity/orders is not a Trading 212 endpoint; posting there was
    // the original defect.
    expect(instance.post).not.toHaveBeenCalledWith(
      '/equity/orders',
      expect.anything(),
    );
  });

  it('rejects an order before any request when writes are disabled', async () => {
    const instance = mockAxios();
    const client = await freshClient({ TRADING212_ALLOW_WRITES: 'false' });

    await expect(
      client.placeOrder({
        type: 'MARKET',
        ticker: 'AAPL_US_EQ',
        quantity: 1,
      }),
    ).rejects.toThrow(/Write operations are disabled/);
    expect(instance.post).not.toHaveBeenCalled();
  });

  it('rejects an invalid order before any request is made', async () => {
    const instance = mockAxios();
    const client = await freshClient();

    await expect(
      client.placeOrder({
        type: 'LIMIT',
        ticker: 'AAPL_US_EQ',
        quantity: 1,
        timeValidity: 'DAY',
      } as never),
    ).rejects.toThrow(/limitPrice/);
    expect(instance.post).not.toHaveBeenCalled();
  });
});

describe('Trading212Client read endpoints', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests the documented paths', async () => {
    const instance = mockAxios();
    const client = await freshClient();

    instance.get.mockResolvedValue({
      data: {
        cash: { availableToTrade: 1, inPies: 0, reservedForOrders: 0 },
        currency: 'GBP',
        id: 1,
        investments: {
          currentValue: 1,
          realizedProfitLoss: 0,
          totalCost: 1,
          unrealizedProfitLoss: 0,
        },
        totalValue: 2,
      },
    });
    await client.getAccountSummary();
    expect(instance.get.mock.calls[0][0]).toBe('/equity/account/summary');

    instance.get.mockResolvedValue({ data: [] });
    await client.getPositions();
    expect(instance.get.mock.calls[1][0]).toBe('/equity/positions');

    await client.getOrders();
    expect(instance.get.mock.calls[2][0]).toBe('/equity/orders');

    await client.getExchanges();
    expect(instance.get.mock.calls[3][0]).toBe('/equity/metadata/exchanges');

    await client.getInstruments();
    expect(instance.get.mock.calls[4][0]).toBe('/equity/metadata/instruments');
  });

  it('passes a ticker filter to /equity/positions', async () => {
    const instance = mockAxios();
    const client = await freshClient();
    instance.get.mockResolvedValue({ data: [] });

    await client.getPositions('AAPL_US_EQ');
    expect(instance.get.mock.calls[0][1]).toEqual({
      params: { ticker: 'AAPL_US_EQ' },
    });
  });

  it('forwards pagination parameters on history endpoints', async () => {
    const instance = mockAxios();
    const client = await freshClient();
    instance.get.mockResolvedValue({ data: { items: [], nextPagePath: null } });

    await client.getDividends({ limit: 50, cursor: 201931094 });
    expect(instance.get.mock.calls[0][0]).toBe('/equity/history/dividends');
    expect(instance.get.mock.calls[0][1]).toEqual({
      params: { limit: 50, cursor: 201931094 },
    });
  });

  it('rejects a limit above the documented maximum of 50', async () => {
    const instance = mockAxios();
    const client = await freshClient();

    await expect(client.getDividends({ limit: 100 })).rejects.toThrow(
      /must not exceed 50/,
    );
    expect(instance.get).not.toHaveBeenCalled();
  });

  it('sends a time bound to transactions and a ticker to dividends', async () => {
    const instance = mockAxios();
    const client = await freshClient();
    instance.get.mockResolvedValue({ data: { items: [], nextPagePath: null } });

    await client.getTransactionHistory({ time: '2026-01-01T00:00:00Z' });
    expect(instance.get.mock.calls[0][1].params).toMatchObject({
      time: '2026-01-01T00:00:00Z',
    });

    await client.getOrderHistory({ ticker: 'AAPL_US_EQ' });
    expect(instance.get.mock.calls[1][1].params).toMatchObject({
      ticker: 'AAPL_US_EQ',
    });
  });

  it('refuses filters the endpoint does not support', async () => {
    const instance = mockAxios();
    const client = await freshClient();

    // /history/transactions has no ticker filter, and /history/dividends has
    // no time bound. Sending either earns a 400 from the API, so they are
    // rejected before the request goes out.
    await expect(
      client.getTransactionHistory({ ticker: 'AAPL_US_EQ' } as never),
    ).rejects.toThrow(/Validation failed/);

    await expect(
      client.getDividends({ time: '2026-01-01T00:00:00Z' } as never),
    ).rejects.toThrow(/Validation failed/);

    expect(instance.get).not.toHaveBeenCalled();
  });

  it('cancels an order by numeric id', async () => {
    const instance = mockAxios();
    const client = await freshClient();

    await client.cancelOrder(52753330058);
    expect(instance.delete).toHaveBeenCalledWith(
      '/equity/orders/52753330058',
    );
  });
});
