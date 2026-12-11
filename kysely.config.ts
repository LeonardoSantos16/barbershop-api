import { existsSync } from 'node:fs';
import { defineConfig } from 'kysely-ctl';
import { loadMigrationConfig } from './src/config.js';
import { createDatabase } from './src/db/database.js';

if (existsSync('.env')) {
  process.loadEnvFile();
}

export default defineConfig({
  kysely: createDatabase({
    connectionString: loadMigrationConfig().databaseUrl,
    onIdleClientError: (error) => {
      console.error(error);
    },
  }),
  migrations: {
    migrationFolder: 'src/db/migrations',
  },
  seeds: {
    seedFolder: 'src/db/seeds',
  },
});
