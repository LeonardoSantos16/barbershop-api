import { sql, type Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  MissingTenantContextError,
  runWithTenant,
} from '../context/tenant-context.js';
import { createDatabase, type Database } from './database.js';
import { withTenantTransaction } from './tenant-transaction.js';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';

async function currentTenant(db: Kysely<Database>): Promise<string | null> {
  const { rows } = await sql<{
    tenantId: string | null;
  }>`select nullif(current_setting('app.tenant_id', true), '') as tenant_id`.execute(
    db,
  );
  return rows[0]?.tenantId ?? null;
}

describe('withTenantTransaction (integration)', () => {
  let db: Kysely<Database>;

  beforeAll(() => {
    db = createDatabase({
      connectionString: inject('databaseUrl'),
      onIdleClientError: () => undefined,
    });
  });

  afterAll(async () => {
    await db.destroy();
  });

  it('makes the context tenant visible inside the transaction', async () => {
    const seen = await runWithTenant(TENANT_A, () =>
      withTenantTransaction(db, (trx) => currentTenant(trx)),
    );

    expect(seen).toBe(TENANT_A);
  });

  it('keeps concurrent transactions on their own tenant', async () => {
    const seen = await Promise.all(
      [TENANT_A, TENANT_B, TENANT_A, TENANT_B].map((tenantId) =>
        runWithTenant(tenantId, () =>
          withTenantTransaction(db, async (trx) => {
            await sql`select pg_sleep(0.05)`.execute(trx);
            return currentTenant(trx);
          }),
        ),
      ),
    );

    expect(seen).toEqual([TENANT_A, TENANT_B, TENANT_A, TENANT_B]);
  });

  it('fails without a tenant context before touching the database', async () => {
    await expect(
      withTenantTransaction(db, () => Promise.resolve()),
    ).rejects.toThrow(MissingTenantContextError);
  });

  it('rolls back and rethrows when the callback fails', async () => {
    await expect(
      runWithTenant(TENANT_A, () =>
        withTenantTransaction(db, () => Promise.reject(new Error('boom'))),
      ),
    ).rejects.toThrow('boom');
  });
});
