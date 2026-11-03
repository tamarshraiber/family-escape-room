import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { loadJson } from '../validation/loadJson.js';
import { ValidationError } from '../validation/validator.js';

const LOCALE_EXT = '.json';

/**
 * @typedef {{ meta: { name: string, dir: 'ltr' | 'rtl' }, strings: Record<string, string> }} Locale
 */

/**
 * Loads every locale file in a folder. The file name is the language code, so adding a language is adding a file.
 * All languages must define the same keys, so a missing translation fails at startup, not in front of players.
 * @param {string} dir
 * @returns {Promise<Record<string, Locale>>}
 */
export async function loadLocales(dir) {
  const files = (await readdir(dir)).filter((f) => f.endsWith(LOCALE_EXT));
  /** @type {Record<string, Locale>} */
  const locales = {};
  for (const file of files) {
    locales[path.basename(file, LOCALE_EXT)] = await loadJson(path.join(dir, file), 'locale');
  }
  assertSameKeys(dir, locales);
  return locales;
}

/**
 * @param {string} dir
 * @param {Record<string, Locale>} locales
 */
function assertSameKeys(dir, locales) {
  const languages = Object.keys(locales);
  const allKeys = new Set(languages.flatMap((lang) => Object.keys(locales[lang].strings)));
  const problems = [];
  for (const lang of languages) {
    for (const key of allKeys) {
      if (!(key in locales[lang].strings)) problems.push(`${lang} is missing key "${key}"`);
    }
  }
  if (problems.length) throw new ValidationError(dir, problems);
}

/**
 * Builds a lookup function. Falls back to the default language, then to the key itself, so a gap is visible but never crashes.
 * @param {Record<string, Locale>} locales
 * @param {string} defaultLanguage
 * @returns {(lang: string, key: string, params?: Record<string, string | number>) => string}
 */
export function createTranslator(locales, defaultLanguage) {
  return (lang, key, params = {}) => {
    const text = locales[lang]?.strings[key] ?? locales[defaultLanguage]?.strings[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
  };
}
