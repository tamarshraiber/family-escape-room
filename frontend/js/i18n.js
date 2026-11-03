import { config } from '../config.js';

const STORAGE_KEY = 'language';

/** @type {{ lang: string, strings: Record<string, string> } | null} */
let current = null;

/**
 * @param {string} path
 * @returns {Promise<any>}
 */
async function getJson(path) {
  const response = await fetch(`${config.apiBaseUrl}${path}`);
  if (!response.ok) throw new Error(`${path} failed (${response.status})`);
  return response.json();
}

/**
 * Loads a language from the backend and applies its text direction to the page.
 * Falls back to the backend's default language when none (or an unknown one) is requested.
 * @param {string} [requested]
 * @returns {Promise<string>} the language that was applied
 */
export async function setLanguage(requested) {
  const { defaultLanguage, languages } = await getJson('/api/languages');
  const lang = languages.some((l) => l.code === requested) ? requested : defaultLanguage;
  const locale = await getJson(`/api/locales/${lang}`);

  current = { lang, strings: locale.strings };
  document.documentElement.lang = lang;
  document.documentElement.dir = locale.meta.dir;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Storage can be blocked; the choice just won't be remembered.
  }
  return lang;
}

/** @returns {string | undefined} */
export function savedLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * @param {string} key
 * @param {Record<string, string | number>} [params]
 * @returns {string}
 */
export function t(key, params = {}) {
  const text = current?.strings[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
}
