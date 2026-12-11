import { sql, type Kysely, type Transaction } from 'kysely';
import { getTenantId } from '../context/tenant-context.js';
import type { Database } from './database.js';

export async function withTenantTransaction<T>(
  db: Kysely<Database>,
  fn: (trx: Transaction<Database>) => Promise<T>,
): Promise<T> {
  const tenantId = getTenantId();
  return db.transaction().execute(async (trx) => {
    await sql`select set_config('app.tenant_id', ${tenantId}, true)`.execute(
      trx,
    );
    return fn(trx);
  });
}
