import { describe, expect, it } from 'vitest';
import { FolderMigrationProvider, MIGRATIONS_FOLDER } from './migrator.js';

describe('FolderMigrationProvider', () => {
  it('loads every migration in name order with up and down', async () => {
    const migrations = await new FolderMigrationProvider(
      MIGRATIONS_FOLDER,
    ).getMigrations();

    const names = Object.keys(migrations);
    expect(names.length).toBeGreaterThan(0);
    expect(names).toEqual([...names].sort());
    for (const migration of Object.values(migrations)) {
      expect(migration).toHaveProperty('up', expect.any(Function));
      expect(migration).toHaveProperty('down', expect.any(Function));
    }
  });
});
