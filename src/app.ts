import Fastify, { type FastifyInstance } from 'fastify';
import openapiGlue from 'fastify-openapi-glue';
import { fileURLToPath } from 'node:url';

const specification = fileURLToPath(
  new URL('../openapi.yaml', import.meta.url),
);

export interface AppOptions {
  logger?: boolean;
}

export async function buildApp(
  options: AppOptions = {},
): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false });

  await app.register(openapiGlue, {
    specification,
    serviceHandlers: {},
  });

  return app;
}
