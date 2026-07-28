// src/version.ts
// Server version reported to MCP clients on initialize.
//
// Kept in its own module so tests can assert it matches package.json without
// importing src/index.ts, which starts the server on import.
//
// Update this together with the "version" field in package.json.
export const SERVER_VERSION = '1.0.0';
