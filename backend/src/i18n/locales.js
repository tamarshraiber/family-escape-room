import { readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { loadJson } from '../validation/loadJson.js';

const LOCALE_EXTENSION = '.json';

/**
 * Loads every UI language file in the locales folder. The language code is the file name
 * ("he.json" -> "he"), so adding a language means adding a file and nothing else.
 * @param {string} localesDir
 * @returns {Record<string, any>} language code -> locale
 */
export function loadLocales(localesDir) {
  let files;
  try {
    files = readdirSync(localesDir).filter((name) => name.endsWith(LOCALE_EXTENSION));
  } catch (error) {
    throw new Error(`Cannot read locales folder "${localesDir}": ${error.message}`);
  }
  if (files.length === 0) {
    throw new Error(`No language files found in "${localesDir}"`);
  }
  return Object.fromEntries(
    files.map((file) => [basename(file, LOCALE_EXTENSION), loadJson(join(localesDir, file), 'locale')]),
  );
}

/**
 * The short list a language picker needs (no texts).
 * @param {Record<string, any>} locales
 * @returns {{ code: string, name: string, direction: string }[]}
 */
export function listLanguages(locales) {
  return Object.entries(locales).map(([code, { name, direction }]) => ({ code, name, direction }));
}
