import { afterEach, describe, expect, inject, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { createDatabase, createDatabaseCheck } from '../db/database.js';
import { expectToMatchContract } from '../testing/contract.js';

const READY = '/v1/health/ready';
const UNREACHABLE_DATABASE_URL =
  'postgres://barbershop_app:app@127.0.0.1:1/barbershop';

describe('health endpoints (integration)', () => {
  let app: FastifyInstance | undefined;
  let db: ReturnType<typeof createDatabase> | undefined;

  async function start(connectionString: string): Promise<FastifyInstance> {
    db = createDatabase({
      connectionString,
      onIdleClientError: () => undefined,
    });
    app = await buildApp({
      checkDatabase: createDatabaseCheck(db),
      readinessTimeoutMs: 2000,
    });
    return app;
  }

  afterEach(async () => {
    await app?.close();
    await db?.destroy();
  });

  it('readiness responds 200 against a real database', async () => {
    const response = await (
      await start(inject('databaseUrl'))
    ).inject({ method: 'GET', url: READY });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      checks: { database: 'ok' },
    });
    expectToMatchContract(response, 'GET', READY);
  });

  it('readiness responds 503 without details when the database is unreachable', async () => {
    const response = await (
      await start(UNREACHABLE_DATABASE_URL)
    ).inject({ method: 'GET', url: READY });

    expect(response.statusCode).toBe(503);
    expect(response.body).not.toMatch(
      /ECONNREFUSED|127\.0\.0\.1|barbershop_app/,
    );
    expectToMatchContract(response, 'GET', READY);
  });
});
