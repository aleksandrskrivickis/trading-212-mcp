// src/tools/instruments.ts
// Instruments metadata tool.

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { client } from '../client-instance.js';
import { Instrument } from '../types.js';
import { errorMessage } from './shared.js';

export const getInstrumentsTool: Tool = {
  name: 'get_instruments',
  description:
    'List all tradeable instruments (16,000+ entries — large response). ' +
    'Endpoint: GET /equity/metadata/instruments.',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
  },
};

export const executeGetInstruments = async (): Promise<string> => {
  try {
    const instruments: Instrument[] = await client.getInstruments();
    return JSON.stringify(instruments, null, 2);
  } catch (error) {
    const msg = `Failed to fetch instruments: ${errorMessage(error)}`;
    console.error('[TRADING212_MCP] getInstruments error:', error);
    throw new Error(msg);
  }
};

