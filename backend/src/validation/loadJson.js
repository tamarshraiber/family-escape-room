import { readFile } from 'node:fs/promises';
import { validate, ValidationError } from './validator.js';

/**
 * Reads a JSON file and validates it against a schema. Boundary for all data loaded from disk.
 * @param {string} filePath
 * @param {string} schemaName
 * @returns {Promise<any>}
 */
export async function loadJson(filePath, schemaName) {
  let text;
  try {
    text = await readFile(filePath, 'utf8');
  } catch (err) {
    throw new ValidationError(filePath, [`cannot read file (${err.code})`]);
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new ValidationError(filePath, [`invalid JSON (${err.message})`]);
  }
  validate(schemaName, data, filePath);
  return data;
}
