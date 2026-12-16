import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Kysely } from 'kysely';
import {
  Migrator,
  type Migration,
  type MigrationProvider,
} from 'kysely/migration';
import type { Database } from './database.js';

export const MIGRATIONS_FOLDER = fileURLToPath(
  new URL('./migrations', import.meta.url),
);

const MIGRATION_FILE = /^\d+_[\w-]+\.(ts|js)$/;

export class FolderMigrationProvider implements MigrationProvider {
  constructor(private readonly folder: string) {}

  async getMigrations(): Promise<Record<string, Migration>> {
    const files = (await readdir(this.folder))
      .filter((file) => MIGRATION_FILE.test(file) && !file.endsWith('.d.ts'))
      .sort();
    const migrations: Record<string, Migration> = {};
    for (const file of files) {
      const url = pathToFileURL(path.join(this.folder, file)).href;
      migrations[path.parse(file).name] = (await import(url)) as Migration;
    }
    return migrations;
  }
}

export async function migrateToLatest(db: Kysely<Database>): Promise<void> {
  const migrator = new Migrator({
    db,
    provider: new FolderMigrationProvider(MIGRATIONS_FOLDER),
  });
  const { error } = await migrator.migrateToLatest();
  if (error) {
    throw new Error('Migration to latest failed', { cause: error });
  }
}
