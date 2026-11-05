import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';

const SCHEMAS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../schemas');
const SCHEMA_SUFFIX = '.schema.json';

// Every file in schemas/ is registered by its name ("manifest.schema.json" -> "manifest"),
// so adding a schema needs no change here.
const ajv = new Ajv({ allErrors: true });
for (const file of readdirSync(SCHEMAS_DIR).filter((name) => name.endsWith(SCHEMA_SUFFIX))) {
  ajv.addSchema(JSON.parse(readFileSync(resolve(SCHEMAS_DIR, file), 'utf8')), file.slice(0, -SCHEMA_SUFFIX.length));
}

/**
 * @param {import('ajv').ErrorObject} error
 * @returns {string}
 */
function describeError(error) {
  const extra = error.params.additionalProperty ? ` "${error.params.additionalProperty}"` : '';
  return `${error.instancePath || '/'} ${error.message}${extra}`;
}

/**
 * Checks data against one of the schemas in backend/schemas/.
 * @param {string} schemaName e.g. "manifest"
 * @param {unknown} data
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validate(schemaName, data) {
  const check = ajv.getSchema(schemaName);
  if (!check) {
    throw new Error(`Unknown schema "${schemaName}"`);
  }
  const valid = Boolean(check(data));
  return { valid, errors: valid ? [] : (check.errors ?? []).map(describeError) };
}

/**
 * Like validate, but throws one readable error. For boundaries where bad data must stop the flow.
 * @param {string} schemaName
 * @param {unknown} data
 * @param {string} label what is being checked, shown in the error (e.g. a file path)
 */
export function assertValid(schemaName, data, label) {
  const { valid, errors } = validate(schemaName, data);
  if (!valid) {
    throw new Error(`${label} is not a valid ${schemaName}:\n- ${errors.join('\n- ')}`);
  }
}
