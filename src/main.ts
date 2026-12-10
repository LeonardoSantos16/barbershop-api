import { buildApp } from './app.js';

const port = Number(process.env['PORT'] ?? 3000);

const app = await buildApp({
  logger: true,
  checkDatabase: () =>
    Promise.reject(new Error('database is not configured yet')),
});

try {
  await app.listen({ host: '0.0.0.0', port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
