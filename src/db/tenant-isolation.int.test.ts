import { sql, type Kysely } from 'kysely';
import { afterEach, describe, expect, inject, it } from 'vitest';
import { runWithTenant } from '../context/tenant-context.js';
import { createDatabase, type Database } from './database.js';
import { withTenantTransaction } from './tenant-transaction.js';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';

interface Session {
  pid: number;
  tenantId: string | null;
}

async function session(db: Kysely<Database>): Promise<Session> {
  const { rows } = await sql<Session>`
    select pg_backend_pid() as pid,
           nullif(current_setting('app.tenant_id', true), '') as tenant_id
  `.execute(db);
  const [row] = rows;
  if (!row) {
    throw new Error('session query returned no rows');
  }
  return row;
}

describe('tenant isolation across pooled connections (ADR 0003)', () => {
  let db: Kysely<Database> | undefined;

  function singleConnectionPool(): Kysely<Database> {
    db = createDatabase({
      connectionString: inject('databaseUrl'),
      onIdleClientError: () => undefined,
      maxConnections: 1,
    });
    return db;
  }

  afterEach(async () => {
    await db?.destroy();
  });

  it('does not carry the tenant of the previous request to the reused connection', async () => {
    const pool = singleConnectionPool();

    const first = await runWithTenant(TENANT_A, () =>
      withTenantTransaction(pool, (trx) => session(trx)),
    );
    const next = await session(pool);

    expect(first.tenantId).toBe(TENANT_A);
    expect(next.pid).toBe(first.pid);
    expect(next.tenantId).toBeNull();
  });

  it('gives the next request on the same connection only its own tenant', async () => {
    const pool = singleConnectionPool();

    const first = await runWithTenant(TENANT_A, () =>
      withTenantTransaction(pool, (trx) => session(trx)),
    );
    const second = await runWithTenant(TENANT_B, () =>
      withTenantTransaction(pool, (trx) => session(trx)),
    );

    expect(second.pid).toBe(first.pid);
    expect(second.tenantId).toBe(TENANT_B);
  });

  it('does not carry the tenant after a failed transaction', async () => {
    const pool = singleConnectionPool();
    let pid: number | undefined;

    await expect(
      runWithTenant(TENANT_A, () =>
        withTenantTransaction(pool, async (trx) => {
          pid = (await session(trx)).pid;
          throw new Error('boom');
        }),
      ),
    ).rejects.toThrow('boom');
    const next = await session(pool);

    expect(next.pid).toBe(pid);
    expect(next.tenantId).toBeNull();
  });

  it('would leak with a session-level setting (why SET LOCAL is required)', async () => {
    const pool = singleConnectionPool();

    await pool.transaction().execute(async (trx) => {
      await sql`select set_config('app.tenant_id', ${TENANT_A}, false)`.execute(
        trx,
      );
    });
    const next = await session(pool);

    expect(next.tenantId).toBe(TENANT_A);
  });
});
