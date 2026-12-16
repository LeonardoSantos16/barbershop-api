import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`create extension btree_gist`.execute(db);

  await sql`
    alter default privileges in schema public
    grant select, insert, update, delete on tables to barbershop_app
  `.execute(db);

  await db.schema
    .createTable('tenants')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`gen_random_uuid()`),
    )
    .addColumn('slug', 'text', (col) => col.notNull().unique())
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addCheckConstraint(
      'tenants_slug_format',
      sql`slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 63`,
    )
    .addCheckConstraint('tenants_name_not_blank', sql`btrim(name) <> ''`)
    .execute();

  await sql`revoke insert, update, delete on tenants from barbershop_app`.execute(
    db,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('tenants').execute();

  await sql`
    alter default privileges in schema public
    revoke select, insert, update, delete on tables from barbershop_app
  `.execute(db);

  await sql`drop extension btree_gist`.execute(db);
}
