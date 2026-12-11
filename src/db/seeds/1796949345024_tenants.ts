import type { Kysely } from 'kysely';
import type { Database } from '../database.js';

export const SEED_TENANT = {
  id: '0ffb1481-7f60-494c-8a38-c4103706f58c',
  slug: 'barbearia-modelo',
  name: 'Barbearia Modelo',
} as const;

export async function seed(db: Kysely<Database>): Promise<void> {
  await db
    .insertInto('tenants')
    .values(SEED_TENANT)
    .onConflict((oc) =>
      oc.column('id').doUpdateSet((eb) => ({
        slug: eb.ref('excluded.slug'),
        name: eb.ref('excluded.name'),
      })),
    )
    .execute();
}
