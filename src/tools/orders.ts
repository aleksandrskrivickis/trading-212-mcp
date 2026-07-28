// src/tools/orders.ts
// Orders-related tools.

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { client } from '../client-instance.js';
import { Order, PlaceOrderRequest } from '../types.js';
import { errorMessage } from './shared.js';

export const getOrdersTool: Tool = {
  name: 'get_orders',
  description:
    'Get all pending orders. A negative quantity indicates a SELL order. ' +
    'Endpoint: GET /equity/orders.',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
  },
};

export const getOrderByIdTool: Tool = {
  name: 'get_order_by_id',
  description:
    'Get a single pending order by its numeric ID. ' +
    'Endpoint: GET /equity/orders/{id}.',
  inputSchema: {
    type: 'object',
    properties: {
      orderId: {
        type: 'number',
        description: 'Numeric order ID, e.g. 52753330058',
      },
    },
    required: ['orderId'],
  },
};

export const placeOrderTool: Tool = {
  name: 'place_order',
  description:
    'Place a new order. Disabled unless TRADING212_ALLOW_WRITES=true. ' +
    'IMPORTANT: order side is expressed by the sign of quantity — a positive ' +
    'quantity BUYS and a negative quantity SELLS. Orders execute only in the ' +
    'account\'s primary currency. Each order type posts to its own endpoint: ' +
    'POST /equity/orders/{market,limit,stop,stop_limit}. These endpoints are ' +
    'not idempotent, so sending the same request twice may create duplicate ' +
    'orders.',
  inputSchema: {
    type: 'object',
    properties: {
      type: {
        type: 'string',
        enum: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'],
        description:
          'Order type. Determines which endpoint is used and which price ' +
          'fields are required.',
      },
      ticker: {
        type: 'string',
        description:
          'Trading 212 instrument ticker from get_instruments, e.g. AAPL_US_EQ',
      },
      quantity: {
        type: 'number',
        description:
          'Number of shares. Positive to buy, negative to sell. Must be non-zero.',
      },
      limitPrice: {
        type: 'number',
        description: 'Limit price. Required for LIMIT and STOP_LIMIT orders.',
      },
      stopPrice: {
        type: 'number',
        description: 'Stop price. Required for STOP and STOP_LIMIT orders.',
      },
      timeValidity: {
        type: 'string',
        enum: ['DAY', 'GOOD_TILL_CANCEL'],
        description:
          'How long the order stays active. Required for LIMIT, STOP and ' +
          'STOP_LIMIT orders; not used for MARKET orders. Note the value is ' +
          'GOOD_TILL_CANCEL, not GTC.',
      },
      extendedHours: {
        type: 'boolean',
        description:
          'MARKET orders only: allow filling outside the standard trading session.',
      },
    },
    required: ['type', 'ticker', 'quantity'],
  },
};

export const cancelOrderTool: Tool = {
  name: 'cancel_order',
  description:
    'Cancel a pending order by its numeric ID. Cancellation is not guaranteed ' +
    'if the order is already filling. Disabled unless ' +
    'TRADING212_ALLOW_WRITES=true. Endpoint: DELETE /equity/orders/{id}.',
  inputSchema: {
    type: 'object',
    properties: {
      orderId: {
        type: 'number',
        description: 'Numeric ID of the order to cancel, e.g. 52753330058',
      },
    },
    required: ['orderId'],
  },
};

/** Executes pending-orders retrieval. */
export const executeGetOrders = async (): Promise<string> => {
  try {
    const orders: Order[] = await client.getOrders();
    return JSON.stringify(orders, null, 2);
  } catch (error) {
    const msg = `Failed to fetch orders: ${errorMessage(error)}`;
    console.error('[TRADING212_MCP] getOrders error:', error);
    throw new Error(msg);
  }
};

/** Executes single-order retrieval. */
export const executeGetOrderById = async (
  orderId: number,
): Promise<string> => {
  try {
    const order: Order = await client.getOrderById(orderId);
    return JSON.stringify(order, null, 2);
  } catch (error) {
    const msg = `Failed to fetch order ${orderId}: ${errorMessage(error)}`;
    console.error('[TRADING212_MCP] getOrderById error:', { orderId, error });
    throw new Error(msg);
  }
};

/** Executes order placement. Validation happens inside the client. */
export const executePlaceOrder = async (
  args: PlaceOrderRequest,
): Promise<string> => {
  try {
    const order: Order = await client.placeOrder(args);
    return JSON.stringify(order, null, 2);
  } catch (error) {
    const msg = `Failed to place order for ${args?.ticker}: ${errorMessage(
      error,
    )}`;
    console.error('[TRADING212_MCP] placeOrder error:', { args, error });
    throw new Error(msg);
  }
};

/** Executes order cancellation. Validation happens inside the client. */
export const executeCancelOrder = async (orderId: number): Promise<string> => {
  try {
    await client.cancelOrder(orderId);
    return JSON.stringify({
      success: true,
      message:
        `Cancellation request submitted for order ${orderId}. Cancellation is not guaranteed if the order is already filling.`,
    });
  } catch (error) {
    const msg = `Failed to cancel order ${orderId}: ${errorMessage(error)}`;
    console.error('[TRADING212_MCP] cancelOrder error:', { orderId, error });
    throw new Error(msg);
  }
};
