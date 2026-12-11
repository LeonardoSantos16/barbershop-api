import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase, createDatabaseCheck } from './db/database.js';

const config = loadConfig();

const db = createDatabase({
  connectionString: config.databaseUrl,
  onIdleClientError: (error) => {
    app.log.warn({ err: error }, 'idle database connection error');
  },
});

const app = await buildApp({
  logger: true,
  checkDatabase: createDatabaseCheck(db),
});
app.addHook('onClose', async () => {
  await db.destroy();
});

try {
  await app.listen({ host: '0.0.0.0', port: config.port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
