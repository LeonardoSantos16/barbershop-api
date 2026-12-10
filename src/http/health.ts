import type { FastifyReply, FastifyRequest } from 'fastify';

export type DatabaseCheck = () => Promise<void>;

export interface HealthOptions {
  checkDatabase: DatabaseCheck;
  readinessTimeoutMs: number;
}

type CheckStatus = 'ok' | 'error';

interface Readiness {
  status: CheckStatus;
  checks: { database: CheckStatus };
}

async function withTimeout(promise: Promise<void>, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timed out after ${String(ms)}ms`));
    }, ms);
  });
  try {
    await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function createHealthHandlers({
  checkDatabase,
  readinessTimeoutMs,
}: HealthOptions) {
  return {
    getLiveness: () => ({ status: 'ok' as const }),

    getReadiness: async (
      request: FastifyRequest,
      reply: FastifyReply,
    ): Promise<Readiness> => {
      try {
        await withTimeout(checkDatabase(), readinessTimeoutMs);
        return { status: 'ok', checks: { database: 'ok' } };
      } catch (error) {
        request.log.warn({ err: error }, 'readiness check failed: database');
        void reply.code(503);
        return { status: 'error', checks: { database: 'error' } };
      }
    },
  };
}
