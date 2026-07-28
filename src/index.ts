// src/index.ts
// Main MCP server entry point.

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
  Tool,
} from '@modelcontextprotocol/sdk/types.js';

import { client } from './client-instance.js';
import { PlaceOrderRequest } from './types.js';
import { SERVER_VERSION } from './version.js';

import {
  getAccountSummaryTool,
  getAccountCashTool,
  executeGetAccountSummary,
  executeGetAccountCash,
} from './tools/account.js';
import {
  getPortfolioPositionsTool,
  executeGetPortfolioPositions,
} from './tools/portfolio.js';
import {
  getOrdersTool,
  getOrderByIdTool,
  placeOrderTool,
  cancelOrderTool,
  executeGetOrders,
  executeGetOrderById,
  executePlaceOrder,
  executeCancelOrder,
} from './tools/orders.js';
import {
  getTransactionHistoryTool,
  getDividendsTool,
  getOrderHistoryTool,
  executeGetTransactionHistory,
  executeGetDividends,
  executeGetOrderHistory,
} from './tools/history.js';
import {
  getInstrumentsTool,
  executeGetInstruments,
} from './tools/instruments.js';
import {
  getExchangesTool,
  executeGetExchanges,
} from './tools/exchanges.js';

// Read-only tools are always available.
const readTools: Tool[] = [
  getAccountSummaryTool,
  getAccountCashTool,
  getPortfolioPositionsTool,
  getOrdersTool,
  getOrderByIdTool,
  getTransactionHistoryTool,
  getDividendsTool,
  getOrderHistoryTool,
  getInstrumentsTool,
  getExchangesTool,
];

// Write tools are only listed when explicitly enabled.
const writeTools: Tool[] = client.writesEnabled
  ? [placeOrderTool, cancelOrderTool]
  : [];

const tools: Tool[] = [...readTools, ...writeTools];

const server = new Server(
  {
    name: 'trading-212-mcp',
    version: SERVER_VERSION,
  },
  {
    capabilities: {
      tools: {},
    },
  },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

/**
 * Extracts a numeric `orderId` from raw tool arguments.
 *
 * Order IDs are 64-bit integers. Assistants routinely pass them as strings, so
 * a numeric string is accepted and coerced rather than rejected.
 */
function requireOrderId(args: Record<string, unknown>): number {
  const raw = args.orderId;
  const orderId = typeof raw === 'string' ? Number(raw) : raw;
  if (typeof orderId !== 'number' || !Number.isInteger(orderId)) {
    throw new McpError(
      ErrorCode.InvalidParams,
      'A numeric `orderId` argument is required (e.g. 52753330058)',
    );
  }
  return orderId;
}

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: rawArgs } = request.params;
  const args = (rawArgs ?? {}) as Record<string, unknown>;

  try {
    let result: string;
    switch (name) {
      case 'get_account_summary':
        result = await executeGetAccountSummary();
        break;
      case 'get_account_cash':
        result = await executeGetAccountCash();
        break;
      case 'get_portfolio_positions':
        result = await executeGetPortfolioPositions(args);
        break;
      case 'get_orders':
        result = await executeGetOrders();
        break;
      case 'get_order_by_id':
        result = await executeGetOrderById(requireOrderId(args));
        break;
      case 'get_transaction_history':
        result = await executeGetTransactionHistory(args);
        break;
      case 'get_dividends':
        result = await executeGetDividends(args);
        break;
      case 'get_order_history':
        result = await executeGetOrderHistory(args);
        break;
      case 'get_instruments':
        result = await executeGetInstruments();
        break;
      case 'get_exchanges':
        result = await executeGetExchanges();
        break;
      case 'place_order':
        if (!client.writesEnabled) {
          throw new McpError(
            ErrorCode.MethodNotFound,
            'place_order is disabled. Set TRADING212_ALLOW_WRITES=true to enable it.',
          );
        }
        result = await executePlaceOrder(args as unknown as PlaceOrderRequest);
        break;
      case 'cancel_order': {
        if (!client.writesEnabled) {
          throw new McpError(
            ErrorCode.MethodNotFound,
            'cancel_order is disabled. Set TRADING212_ALLOW_WRITES=true to enable it.',
          );
        }
        result = await executeCancelOrder(requireOrderId(args));
        break;
      }
      default:
        throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
    }

    return { content: [{ type: 'text', text: result }] };
  } catch (error) {
    if (error instanceof McpError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    console.error('[TRADING212_MCP] Tool execution error:', {
      tool: name,
      error: message,
    });
    throw new McpError(
      ErrorCode.InternalError,
      `Tool execution failed: ${message}`,
    );
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(
    `Trading 212 MCP server running on stdio (writes ${
      client.writesEnabled ? 'ENABLED' : 'disabled'
    })`,
  );

  // Release the rate limiter's timers so the process can exit cleanly when the
  // client closes the transport.
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      void client.close().finally(() => process.exit(0));
    });
  }
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
