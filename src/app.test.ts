import { Writable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp, REQUEST_ID_HEADER } from './app.js';

interface LogLine {
  msg: string;
  requestId?: string;
}

function captureLogs(): { lines: LogLine[]; stream: Writable } {
  const lines: LogLine[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      lines.push(JSON.parse(chunk.toString()) as LogLine);
      callback();
    },
  });
  return { lines, stream };
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('buildApp', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    await app?.close();
  });

  it.each(['/v1/health/live', '/v1/health/ready'])(
    'registers GET %s from the OpenAPI contract',
    async (url) => {
      app = await buildApp({ checkDatabase: () => Promise.resolve() });
      await app.ready();

      expect(app.hasRoute({ method: 'GET', url })).toBe(true);
    },
  );

  describe('request id', () => {
    it('tags every log line of a request with the same id and returns it in the response', async () => {
      const { lines, stream } = captureLogs();
      app = await buildApp({
        logger: { level: 'info', stream },
        checkDatabase: () => Promise.resolve(),
      });
      app.get('/log-test', (request) => {
        request.log.info('inside handler');
        return {};
      });

      const response = await app.inject({ method: 'GET', url: '/log-test' });

      const requestId = response.headers[REQUEST_ID_HEADER];
      expect(requestId).toMatch(UUID);
      const requestLines = lines.filter((line) => 'requestId' in line);
      expect(requestLines.map((line) => line.msg)).toEqual([
        'incoming request',
        'inside handler',
        'request completed',
      ]);
      for (const line of requestLines) {
        expect(line.requestId).toBe(requestId);
      }
    });

    it('generates a different id for each request', async () => {
      app = await buildApp({ checkDatabase: () => Promise.resolve() });
      await app.ready();

      const first = await app.inject({ method: 'GET', url: '/v1/health/live' });
      const second = await app.inject({
        method: 'GET',
        url: '/v1/health/live',
      });

      expect(first.headers[REQUEST_ID_HEADER]).toMatch(UUID);
      expect(second.headers[REQUEST_ID_HEADER]).not.toBe(
        first.headers[REQUEST_ID_HEADER],
      );
    });

    it('ignores a request id sent by the client', async () => {
      app = await buildApp({ checkDatabase: () => Promise.resolve() });
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/v1/health/live',
        headers: { [REQUEST_ID_HEADER]: 'injected-id' },
      });

      expect(response.headers[REQUEST_ID_HEADER]).not.toBe('injected-id');
      expect(response.headers[REQUEST_ID_HEADER]).toMatch(UUID);
    });
  });
});
