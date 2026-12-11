import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const DATABASE_URL = 'postgres://user:pass@localhost:5432/db';

describe('loadConfig', () => {
  it('reads the database url and the port', () => {
    expect(loadConfig({ DATABASE_URL, PORT: '8080' })).toEqual({
      port: 8080,
      databaseUrl: DATABASE_URL,
    });
  });

  it('defaults the port to 3000', () => {
    expect(loadConfig({ DATABASE_URL }).port).toBe(3000);
  });

  it('fails when DATABASE_URL is missing', () => {
    expect(() => loadConfig({})).toThrow(
      'Missing required environment variable DATABASE_URL',
    );
  });

  it.each(['abc', '0', '70000', '80.5'])('rejects PORT=%s', (value) => {
    expect(() => loadConfig({ DATABASE_URL, PORT: value })).toThrow(
      `Invalid PORT: ${value}`,
    );
  });
});
