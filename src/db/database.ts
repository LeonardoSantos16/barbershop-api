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

const DEFAULT_MAX_CONNECTIONS = 10;

export interface DatabaseOptions {
  connectionString: string;
  onIdleClientError: (error: Error) => void;
  maxConnections?: number;
}

export function createDatabase({
  connectionString,
  onIdleClientError,
  maxConnections = DEFAULT_MAX_CONNECTIONS,
}: DatabaseOptions): Kysely<Database> {
  const pool = new pg.Pool({ connectionString, max: maxConnections });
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
