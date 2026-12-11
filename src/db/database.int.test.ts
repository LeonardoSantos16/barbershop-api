import { sql } from 'kysely';
import { afterEach, describe, expect, inject, it, vi } from 'vitest';
import { createDatabase, createDatabaseCheck } from './database.js';

type Db = ReturnType<typeof createDatabase>;

describe('database (integration)', () => {
  const opened: Db[] = [];

  function open(
    onIdleClientError: (error: Error) => void = () => undefined,
    applicationName = 'barbershop-test',
  ): Db {
    const url = new URL(inject('databaseUrl'));
    url.searchParams.set('application_name', applicationName);
    const db = createDatabase({
      connectionString: url.toString(),
      onIdleClientError,
    });
    opened.push(db);
    return db;
  }

  afterEach(async () => {
    await Promise.all(opened.splice(0).map((db) => db.destroy()));
  });

  it('connects as barbershop_app', async () => {
    const { rows } = await sql<{
      user: string;
    }>`select current_user as user`.execute(open());

    expect(rows[0]?.user).toBe('barbershop_app');
  });

  it('can read tenants but not write them', async () => {
    const db = open();

    await expect(
      db.selectFrom('tenants').selectAll().execute(),
    ).resolves.toBeInstanceOf(Array);
    await expect(
      db.insertInto('tenants').values({ slug: 'denied', name: 'X' }).execute(),
    ).rejects.toThrow('permission denied for table tenants');
  });

  it('runs the readiness check query', async () => {
    await expect(createDatabaseCheck(open())()).resolves.toBeUndefined();
  });

  it('survives an idle connection being terminated by the server', async () => {
    const onIdleClientError = vi.fn();
    const db = open(onIdleClientError, 'idle-termination-test');
    await sql`select 1`.execute(db);

    await sql`
      select pg_terminate_backend(pid) from pg_stat_activity
      where application_name = 'idle-termination-test'
    `.execute(open());

    await vi.waitFor(() => {
      expect(onIdleClientError).toHaveBeenCalledOnce();
    });
    await expect(createDatabaseCheck(db)()).resolves.toBeUndefined();
  });
});
