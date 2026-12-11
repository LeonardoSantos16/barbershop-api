export interface Config {
  port: number;
  databaseUrl: string;
}

export interface MigrationConfig {
  databaseUrl: string;
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

function port(env: NodeJS.ProcessEnv): number {
  const raw = env['PORT'] ?? '3000';
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`Invalid PORT: ${raw}`);
  }
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: port(env),
    databaseUrl: required(env, 'DATABASE_URL'),
  };
}

export function loadMigrationConfig(
  env: NodeJS.ProcessEnv = process.env,
): MigrationConfig {
  return { databaseUrl: required(env, 'MIGRATION_DATABASE_URL') };
}
