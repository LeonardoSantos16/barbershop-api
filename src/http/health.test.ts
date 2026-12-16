import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import type { DatabaseCheck } from './health.js';
import { expectToMatchContract } from '../testing/contract.js';

const LIVE = '/v1/health/live';
const READY = '/v1/health/ready';

const databaseUp: DatabaseCheck = () => Promise.resolve();
const databaseDown: DatabaseCheck = () =>
  Promise.reject(
    new Error('connect ECONNREFUSED 10.0.1.5:5432 user=barbershop_app'),
  );
const databaseHanging: DatabaseCheck = () => new Promise(() => undefined);

describe('health endpoints', () => {
  let app: FastifyInstance | undefined;

  async function start(checkDatabase: DatabaseCheck): Promise<FastifyInstance> {
    app = await buildApp({ checkDatabase, readinessTimeoutMs: 50 });
    return app;
  }

  afterEach(async () => {
    await app?.close();
  });

  describe(`GET ${LIVE}`, () => {
    it('responds 200 with status ok without credentials or tenant', async () => {
      const response = await (
        await start(databaseUp)
      ).inject({
        method: 'GET',
        url: LIVE,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ status: 'ok' });
      expectToMatchContract(response, 'GET', LIVE);
    });

    it('responds 200 without touching the database when it is down', async () => {
      const checkDatabase = vi.fn(databaseDown);

      const response = await (
        await start(checkDatabase)
      ).inject({
        method: 'GET',
        url: LIVE,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ status: 'ok' });
      expect(checkDatabase).not.toHaveBeenCalled();
      expectToMatchContract(response, 'GET', LIVE);
    });
  });

  describe(`GET ${READY}`, () => {
    it('responds 200 when the database answers', async () => {
      const response = await (
        await start(databaseUp)
      ).inject({
        method: 'GET',
        url: READY,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        status: 'ok',
        checks: { database: 'ok' },
      });
      expectToMatchContract(response, 'GET', READY);
    });

    it.each([
      ['fails', databaseDown],
      ['exceeds the timeout', databaseHanging],
    ])(
      'responds 503 without internal details when the database check %s',
      async (_case, checkDatabase) => {
        const response = await (
          await start(checkDatabase)
        ).inject({
          method: 'GET',
          url: READY,
        });

        expect(response.statusCode).toBe(503);
        expect(response.json()).toEqual({
          status: 'error',
          checks: { database: 'error' },
        });
        expect(response.body).not.toMatch(
          /ECONNREFUSED|5432|barbershop_app|timed out|at /,
        );
        expectToMatchContract(response, 'GET', READY);
      },
    );
  });
});
