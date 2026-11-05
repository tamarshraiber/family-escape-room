import { readFileSync } from 'node:fs';
import { assertValid } from './validator.js';

/**
 * Reads a JSON file and checks it against a schema. Every data file (manifest, story, questions,
 * locale) goes through here, so a broken file stops loading with a message that names the file.
 * @param {string} filePath
 * @param {string} schemaName e.g. "manifest"
 * @returns {any} the parsed, validated data
 */
export function loadJson(filePath, schemaName) {
  let data;
  try {
    data = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot read JSON file "${filePath}": ${error.message}`);
  }
  assertValid(schemaName, data, `"${filePath}"`);
  return data;
}
