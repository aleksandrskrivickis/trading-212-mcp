// src/tools/portfolio.ts
// Portfolio-related tools.

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { client } from '../client-instance.js';
import { Position } from '../types.js';
import { errorMessage } from './shared.js';

export const getPortfolioPositionsTool: Tool = {
  name: 'get_portfolio_positions',
  description:
    'Get current open positions: quantity held, quantity available to trade, ' +
    'quantity in pies, average price paid, current price, and a walletImpact ' +
    'breakdown (current value, total cost, unrealised P/L, FX impact). The ' +
    'ticker and instrument name are nested under `instrument`. ' +
    'Endpoint: GET /equity/positions.',
  inputSchema: {
    type: 'object',
    properties: {
      ticker: {
        type: 'string',
        description:
          'Optional ticker filter, e.g. AAPL_US_EQ. Omit to return all positions.',
      },
    },
    required: [],
  },
};

/**
 * Executes portfolio positions retrieval.
 * @returns JSON string of positions array.
 */
export const executeGetPortfolioPositions = async (
  args?: unknown,
): Promise<string> => {
  const a = (args ?? {}) as Record<string, unknown>;
  const ticker = typeof a.ticker === 'string' ? a.ticker : undefined;
  try {
    const positions: Position[] = await client.getPositions(ticker);
    return JSON.stringify(positions, null, 2);
  } catch (error) {
    const errorMsg = `Failed to fetch portfolio positions: ${errorMessage(
      error,
    )}`;
    console.error('[TRADING212_MCP] getPortfolioPositions error:', error);
    throw new Error(errorMsg);
  }
};
