import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { LightMyRequestResponse } from 'fastify';
import { parse } from 'yaml';
import { OPENAPI_SPEC_PATH } from '../contract.js';

const SPEC_ID = 'openapi';

const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema(
  parse(readFileSync(OPENAPI_SPEC_PATH, 'utf8')) as object,
  SPEC_ID,
);

const escapePointer = (segment: string): string =>
  segment.replaceAll('~', '~0').replaceAll('/', '~1');

export function expectToMatchContract(
  response: LightMyRequestResponse,
  method: string,
  path: string,
): void {
  const pointer = [
    'paths',
    path,
    method.toLowerCase(),
    'responses',
    String(response.statusCode),
    'content',
    'application/json',
    'schema',
  ]
    .map(escapePointer)
    .join('/');
  const validate = ajv.getSchema(`${SPEC_ID}#/${pointer}`);
  if (!validate) {
    throw new Error(
      `${method} ${path} has no JSON response ${String(response.statusCode)} in the contract`,
    );
  }
  if (!validate(response.json())) {
    throw new Error(
      `${method} ${path} ${String(response.statusCode)} does not match the contract: ${ajv.errorsText(validate.errors)}`,
    );
  }
}
