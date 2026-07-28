// src/tools/history.ts
// History-related tools (transactions, dividends, order history).

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { client } from '../client-instance.js';
import { PaginationParams } from '../client.js';
import { errorMessage } from './shared.js';

/**
 * Shared pagination inputs. The API defaults `limit` to 20 and caps it at 50.
 * `nextPagePath` in a response carries the cursor for the following page.
 */
const paginationProperties = {
  cursor: {
    oneOf: [{ type: 'string' }, { type: 'number' }],
    description:
      'Pagination cursor taken from the `cursor` parameter of a previous ' +
      "response's nextPagePath (may be a string UUID or a numeric cursor)",
  }
  limit: {
    type: 'number',
    description: 'Items per page. Default 20, maximum 50.',
  },
} as const;

const tickerFilter = {
  ticker: {
    type: 'string',
    description: 'Optional ticker filter, e.g. AAPL_US_EQ',
  },
} as const;

export const getTransactionHistoryTool: Tool = {
  name: 'get_transaction_history',
  description:
    'Get cash transaction history. The `type` field includes DEPOSIT, ' +
    'WITHDRAW, FEE, TRANSFER and INTEREST_ON_FREE_CASH; the API returns ' +
    'values beyond those documented, so treat it as an open set. Paginated. ' +
    'Endpoint: GET /equity/history/transactions.',
  inputSchema: {
    type: 'object',
    properties: {
      ...paginationProperties,
      time: {
        type: 'string',
        description:
          'Return transactions from this ISO 8601 timestamp onward, e.g. ' +
          '2026-01-01T00:00:00Z',
      },
    },
    required: [],
  },
};

export const getDividendsTool: Tool = {
  name: 'get_dividends',
  description:
    'Get dividend payment history. The `type` field covers ordinary ' +
    'dividends and many dividend-equivalent distributions (ORDINARY, BONUS, ' +
    'CAPITAL_GAINS, manufactured payments, and others). Paginated. ' +
    'Endpoint: GET /equity/history/dividends.',
  inputSchema: {
    type: 'object',
    properties: { ...paginationProperties, ...tickerFilter },
    required: [],
  },
};

export const getOrderHistoryTool: Tool = {
  name: 'get_order_history',
  description:
    'Get historical orders paired with their fill details (price, quantity, ' +
    'fees and FX rate under fill.walletImpact). A negative quantity means a ' +
    'SELL. Paginated. Endpoint: GET /equity/history/orders.',
  inputSchema: {
    type: 'object',
    properties: { ...paginationProperties, ...tickerFilter },
    required: [],
  },
};

/**
 * Extracts the shared pagination parameters from raw tool arguments.
 *
 * Only known keys are copied. Endpoint-specific filters are added by the
 * callers below, because the endpoints reject filters they don't support and
 * assistants do sometimes pass a `ticker` to an endpoint that has none.
 */
function pickPagination(args: unknown): PaginationParams {
  const a = (args ?? {}) as Record<string, unknown>;
  const params: PaginationParams = {};
  if (typeof a.cursor === 'string' || typeof a.cursor === 'number') {
    params.cursor = a.cursor;
  }
  if (typeof a.limit === 'number') params.limit = a.limit;
  return params;
}

/** Reads a string argument, or undefined when absent or the wrong type. */
function pickString(args: unknown, key: string): string | undefined {
  const value = (args as Record<string, unknown> | undefined)?.[key];
  return typeof value === 'string' ? value : undefined;
}

export const executeGetTransactionHistory = async (
  args?: unknown,
): Promise<string> => {
  try {
    const result = await client.getTransactionHistory({
      ...pickPagination(args),
      time: pickString(args, 'time'),
    });
    return JSON.stringify(result, null, 2);
  } catch (error) {
    const msg = `Failed to fetch transaction history: ${errorMessage(error)}`;
    console.error('[TRADING212_MCP] getTransactionHistory error:', error);
    throw new Error(msg);
  }
};

export const executeGetDividends = async (args?: unknown): Promise<string> => {
  try {
    const result = await client.getDividends({
      ...pickPagination(args),
      ticker: pickString(args, 'ticker'),
    });
    return JSON.stringify(result, null, 2);
  } catch (error) {
    const msg = `Failed to fetch dividends: ${errorMessage(error)}`;
    console.error('[TRADING212_MCP] getDividends error:', error);
    throw new Error(msg);
  }
};

export const executeGetOrderHistory = async (
  args?: unknown,
): Promise<string> => {
  try {
    const result = await client.getOrderHistory({
      ...pickPagination(args),
      ticker: pickString(args, 'ticker'),
    });
    return JSON.stringify(result, null, 2);
  } catch (error) {
    const msg = `Failed to fetch order history: ${errorMessage(error)}`;
    console.error('[TRADING212_MCP] getOrderHistory error:', error);
    throw new Error(msg);
  }
};
