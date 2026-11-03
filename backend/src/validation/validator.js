import Ajv from 'ajv';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SCHEMAS_DIR = fileURLToPath(new URL('../../schemas/', import.meta.url));
const SCHEMA_SUFFIX = '.schema.json';

export class ValidationError extends Error {
  /**
   * @param {string} label what was being validated, e.g. a file path
   * @param {string[]} problems one readable line per problem
   */
  constructor(label, problems) {
    super(`${label}: ${problems.join('; ')}`);
    this.name = 'ValidationError';
    this.label = label;
    this.problems = problems;
  }
}

// allErrors so a content author sees every problem in one run, not one at a time.
const ajv = new Ajv({ allErrors: true });

for (const file of readdirSync(SCHEMAS_DIR)) {
  if (file.endsWith(SCHEMA_SUFFIX)) {
    ajv.addSchema(JSON.parse(readFileSync(path.join(SCHEMAS_DIR, file), 'utf8')));
  }
}

/**
 * @param {import('ajv').ErrorObject} error
 * @returns {string}
 */
function describe(error) {
  const where = error.instancePath || '(root)';
  if (error.keyword === 'additionalProperties') {
    return `${where} has unknown property "${error.params.additionalProperty}"`;
  }
  return `${where} ${error.message}`;
}

/**
 * Validates data against a named schema (e.g. "manifest") and throws a ValidationError listing every problem.
 * @param {string} schemaName `$id` of a file in backend/schemas
 * @param {unknown} data
 * @param {string} label shown in the error message
 * @returns {void}
 */
export function validate(schemaName, data, label) {
  const check = ajv.getSchema(schemaName);
  if (!check) throw new Error(`Unknown schema "${schemaName}"`);
  if (!check(data)) throw new ValidationError(label, check.errors.map(describe));
}
