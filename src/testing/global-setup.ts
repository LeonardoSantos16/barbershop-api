import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';
import { createDatabase } from '../db/database.js';
import { migrateToLatest } from '../db/migrator.js';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

const DATABASE = 'barbershop';
const OWNER_PASSWORD = 'owner';
const APP_PASSWORD = 'app';

const BOOTSTRAP_SQL = fileURLToPath(
  new URL('../../db/bootstrap.sql', import.meta.url),
);

export default async function setup(project: TestProject) {
  const container = await new PostgreSqlContainer('postgres:17')
    .withDatabase(DATABASE)
    .withCopyFilesToContainer([
      { source: BOOTSTRAP_SQL, target: '/bootstrap/bootstrap.sql' },
    ])
    .start();

  const bootstrap = await container.exec([
    'psql',
    '-v',
    'ON_ERROR_STOP=1',
    '-U',
    container.getUsername(),
    '-d',
    DATABASE,
    '-v',
    `db_name=${DATABASE}`,
    '-v',
    `owner_password=${OWNER_PASSWORD}`,
    '-v',
    `app_password=${APP_PASSWORD}`,
    '-f',
    '/bootstrap/bootstrap.sql',
  ]);
  if (bootstrap.exitCode !== 0) {
    throw new Error(`Database bootstrap failed: ${bootstrap.output}`);
  }

  const url = (user: string, password: string) =>
    `postgres://${user}:${password}@${container.getHost()}:${String(container.getPort())}/${DATABASE}`;

  const owner = createDatabase({
    connectionString: url('barbershop_owner', OWNER_PASSWORD),
    onIdleClientError: () => undefined,
  });
  try {
    await migrateToLatest(owner);
  } finally {
    await owner.destroy();
  }

  project.provide('databaseUrl', url('barbershop_app', APP_PASSWORD));

  return async () => {
    await container.stop();
  };
}
