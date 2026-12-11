import { setTimeout as sleep } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import {
  getTenantId,
  MissingTenantContextError,
  runWithTenant,
} from './tenant-context.js';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';

describe('tenant context', () => {
  it('fails outside of a tenant context', () => {
    expect(() => getTenantId()).toThrow(MissingTenantContextError);
  });

  it('returns the tenant inside the context, across awaits', async () => {
    await runWithTenant(TENANT_A, async () => {
      expect(getTenantId()).toBe(TENANT_A);
      await sleep(5);
      expect(getTenantId()).toBe(TENANT_A);
    });
  });

  it('isolates concurrent contexts', async () => {
    const seen = await Promise.all([
      runWithTenant(TENANT_A, async () => {
        await sleep(10);
        return getTenantId();
      }),
      runWithTenant(TENANT_B, async () => {
        await sleep(1);
        return getTenantId();
      }),
    ]);

    expect(seen).toEqual([TENANT_A, TENANT_B]);
  });

  it('does not leak the tenant after the context ends', async () => {
    await runWithTenant(TENANT_A, () => Promise.resolve());

    expect(() => getTenantId()).toThrow(MissingTenantContextError);
  });
});
