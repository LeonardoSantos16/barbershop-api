import {
  CamelCasePlugin,
  Kysely,
  PostgresDialect,
  sql,
  type Generated,
} from 'kysely';
import pg from 'pg';
import type { DatabaseCheck } from '../http/health.js';

export interface TenantsTable {
  id: Generated<string>;
  slug: string;
  name: string;
  createdAt: Generated<Date>;
}

export interface Database {
  tenants: TenantsTable;
}

const POOL_MAX_CONNECTIONS = 10;

export interface DatabaseOptions {
  connectionString: string;
  onIdleClientError: (error: Error) => void;
}

export function createDatabase({
  connectionString,
  onIdleClientError,
}: DatabaseOptions): Kysely<Database> {
  const pool = new pg.Pool({ connectionString, max: POOL_MAX_CONNECTIONS });
  pool.on('error', onIdleClientError);
  return new Kysely<Database>({
    dialect: new PostgresDialect({ pool }),
    plugins: [new CamelCasePlugin()],
  });
}

export function createDatabaseCheck(db: Kysely<Database>): DatabaseCheck {
  return async () => {
    await sql`select 1`.execute(db);
  };
}
