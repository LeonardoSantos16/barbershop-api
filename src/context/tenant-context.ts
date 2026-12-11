import { AsyncLocalStorage } from 'node:async_hooks';

interface TenantContext {
  tenantId: string;
}

const storage = new AsyncLocalStorage<TenantContext>();

export class MissingTenantContextError extends Error {
  constructor() {
    super('No tenant in the current context');
    this.name = 'MissingTenantContextError';
  }
}

export function runWithTenant<T>(tenantId: string, fn: () => T): T {
  return storage.run({ tenantId }, fn);
}

export function getTenantId(): string {
  const context = storage.getStore();
  if (!context) {
    throw new MissingTenantContextError();
  }
  return context.tenantId;
}
