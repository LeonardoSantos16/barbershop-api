import { randomUUID } from 'node:crypto';
import Fastify, {
  LogController,
  type FastifyInstance,
  type FastifyServerOptions,
} from 'fastify';
import openapiGlue from 'fastify-openapi-glue';
import { OPENAPI_SPEC_PATH } from './contract.js';
import { createHealthHandlers, type DatabaseCheck } from './http/health.js';

export const REQUEST_ID_HEADER = 'x-request-id';

const DEFAULT_READINESS_TIMEOUT_MS = 3000;

export interface AppOptions {
  logger?: FastifyServerOptions['logger'];
  checkDatabase: DatabaseCheck;
  readinessTimeoutMs?: number;
}

export async function buildApp(options: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? false,
    requestIdHeader: false,
    genReqId: () => randomUUID(),
    logController: new LogController({ requestIdLogLabel: 'requestId' }),
  });

  app.addHook('onRequest', (request, reply, done) => {
    void reply.header(REQUEST_ID_HEADER, request.id);
    done();
  });

  await app.register(openapiGlue, {
    specification: OPENAPI_SPEC_PATH,
    serviceHandlers: createHealthHandlers({
      checkDatabase: options.checkDatabase,
      readinessTimeoutMs:
        options.readinessTimeoutMs ?? DEFAULT_READINESS_TIMEOUT_MS,
    }),
  });

  return app;
}
