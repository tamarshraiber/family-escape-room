import { BACKEND_URL } from '../config.js';

const LANGUAGE_STORAGE_KEY = 'language';
const TEXT_ATTRIBUTE = 'data-i18n';

let strings = {};

/**
 * @param {string} path e.g. "/api/languages"
 * @returns {Promise<any>}
 */
export async function fetchApi(path) {
  const response = await fetch(`${BACKEND_URL}${path}`);
  if (!response.ok) {
    throw new Error(`${path} answered ${response.status}`);
  }
  return response.json();
}

/** Looks up a UI text; shows the key itself if it is missing, so gaps are easy to spot. */
export function t(key) {
  return strings[key] ?? key;
}

/** Puts the current texts into every element marked with data-i18n. */
export function translatePage() {
  for (const element of document.querySelectorAll(`[${TEXT_ATTRIBUTE}]`)) {
    element.textContent = t(element.getAttribute(TEXT_ATTRIBUTE));
  }
}

function readSavedLanguage() {
  try {
    return localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null; // storage can be blocked (private window); the page works without it
  }
}

function saveLanguage(code) {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
  } catch {
    // ignore: remembering the language is only a convenience
  }
}

/**
 * Loads a language from the backend and applies its texts and text direction to the page.
 * @param {string} code
 */
export async function setLanguage(code) {
  const locale = await fetchApi(`/api/locales/${encodeURIComponent(code)}`);
  strings = locale.strings;
  document.documentElement.lang = code;
  document.documentElement.dir = locale.direction;
  saveLanguage(code);
  translatePage();
}

/**
 * Starts the page in the saved language, or the backend's default.
 * @returns {Promise<{ languages: { code: string, name: string, direction: string }[], current: string }>}
 */
export async function initI18n() {
  const [languages, { defaultLanguage }] = await Promise.all([fetchApi('/api/languages'), fetchApi('/api/config')]);
  const saved = readSavedLanguage();
  const current = languages.some((language) => language.code === saved) ? saved : defaultLanguage;
  await setLanguage(current);
  return { languages, current };
}
