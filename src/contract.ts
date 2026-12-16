import { fileURLToPath } from 'node:url';

export const OPENAPI_SPEC_PATH = fileURLToPath(
  new URL('../openapi.yaml', import.meta.url),
);
