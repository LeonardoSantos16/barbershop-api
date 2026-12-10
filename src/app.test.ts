import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';

describe('buildApp', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    await app?.close();
  });

  it.each(['/v1/health/live', '/v1/health/ready'])(
    'registers GET %s from the OpenAPI contract',
    async (url) => {
      app = await buildApp();
      await app.ready();

      expect(app.hasRoute({ method: 'GET', url })).toBe(true);
    },
  );
});
