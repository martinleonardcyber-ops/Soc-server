/**
 * Jest Test Setup
 * Configuration and utilities for testing
 */

// Set test environment variables
process.env['NODE_ENV'] = 'test';
process.env['LOG_CONSOLE'] = 'false';
process.env['LOG_FILE'] = 'false';
process.env['DISCORD_WEBHOOK_URL'] = 'https://discord.com/api/webhooks/test/test';
process.env['API_KEY'] = 'test-api-key';
process.env['MONITOR_INTERVAL'] = '60000';

// Mock console to reduce noise in tests
beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation();
  jest.spyOn(console, 'info').mockImplementation();
  jest.spyOn(console, 'warn').mockImplementation();
});

afterAll(() => {
  jest.restoreAllMocks();
});

// Global test timeout
jest.setTimeout(10000);
