// src/tools/account.ts
// Account-related tools.

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { client } from '../client-instance.js';
import { AccountSummary, CashAccount } from '../types.js';
import { errorMessage } from './shared.js';

export const getAccountSummaryTool: Tool = {
  name: 'get_account_summary',
  description:
    'Get the account summary: cash available to trade, cash in pies, cash ' +
    'reserved for orders, investment value, cost basis, realised and ' +
    'unrealised P/L, total account value and the primary account currency. ' +
    'Endpoint: GET /equity/account/summary.',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
  },
};

export const getAccountCashTool: Tool = {
  name: 'get_account_cash',
  description:
    'Get cash balances from the legacy account endpoint (free, invested, ' +
    'blocked, pieCash, P/L). Deprecated: this path is no longer published in ' +
    'the Trading 212 API description although it is still served. Prefer ' +
    'get_account_summary. Endpoint: GET /equity/account/cash.',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
  },
};

/**
 * Executes account summary retrieval.
 * @returns JSON string of AccountSummary.
 */
export const executeGetAccountSummary = async (): Promise<string> => {
  try {
    const summary: AccountSummary = await client.getAccountSummary();
    return JSON.stringify(summary, null, 2);
  } catch (error) {
    const msg = `Failed to fetch account summary: ${errorMessage(error)}`;
    console.error('[TRADING212_MCP] getAccountSummary error:', error);
    throw new Error(msg);
  }
};

/**
 * Executes cash account retrieval.
 * @returns JSON string of CashAccount.
 */
export const executeGetAccountCash = async (): Promise<string> => {
  try {
    const cash: CashAccount = await client.getCash();
    return JSON.stringify(cash, null, 2);
  } catch (error) {
    const msg = `Failed to fetch account cash: ${errorMessage(error)}`;
    console.error('[TRADING212_MCP] getAccountCash error:', error);
    throw new Error(msg);
  }
};
