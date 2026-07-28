// src/client-instance.ts
// Singleton Trading212Client instance for shared rate limiting.

import { Trading212Client } from './client.js';

// Built from environment variables. Import Trading212Client directly to
// construct one with explicit credentials instead.
//
// This runs at module load, so a configuration error surfaces before the
// server's own error handling is installed. Catch it here and exit with a
// readable message rather than an ESM module-load stack trace, which is all
// an MCP client would otherwise show in its logs.
function createClient(): Trading212Client {
  try {
    return new Trading212Client();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      [
        'Trading 212 MCP server failed to start: ' + message,
        '',
        'Set the required environment variables in .env (see .env.example) or',
        'in your MCP client config. TRADING212_API_KEY and TRADING212_API_SECRET',
        'are both required — Trading 212 authenticates with the pair as HTTP',
        'Basic and does not accept the key on its own.',
      ].join('\n'),
    );
    process.exit(1);
  }
}

export const client = createClient();
