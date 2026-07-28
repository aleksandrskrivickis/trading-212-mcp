// src/tools/exchanges.ts
// Exchanges metadata tool.

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { client } from '../client-instance.js';
import { Exchange } from '../types.js';
import { errorMessage } from './shared.js';

export const getExchangesTool: Tool = {
  name: 'get_exchanges',
  description:
    'List the exchanges Trading 212 supports along with their working ' +
    'schedules (upcoming OPEN/CLOSE events). Each instrument references one ' +
    'of these schedules via its workingScheduleId. ' +
    'Endpoint: GET /equity/metadata/exchanges.',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
  },
};

export const executeGetExchanges = async (): Promise<string> => {
  try {
    const exchanges: Exchange[] = await client.getExchanges();
    return JSON.stringify(exchanges, null, 2);
  } catch (error) {
    const msg = `Failed to fetch exchanges: ${errorMessage(error)}`;
    console.error('[TRADING212_MCP] getExchanges error:', error);
    throw new Error(msg);
  }
};
