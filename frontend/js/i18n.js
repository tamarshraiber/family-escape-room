import { fetchApi } from './api.js';
import { setSpeechLanguage } from './speech.js';

const TEXT_ATTRIBUTE = 'data-i18n';

let strings = {};

/** Looks up a UI text; shows the key itself if it is missing, so gaps are easy to spot. */
export function t(key) {
  return strings[key] ?? key;
}

/** Like t(), and fills in {placeholders}: format('play.childCall', { name: 'Noa' }). */
export function format(key, values) {
  return t(key).replace(/\{(\w+)\}/g, (match, name) => (name in values ? String(values[name]) : match));
}

/** Puts the current texts into every element marked with data-i18n. */
export function translatePage() {
  for (const element of document.querySelectorAll(`[${TEXT_ATTRIBUTE}]`)) {
    element.textContent = t(element.getAttribute(TEXT_ATTRIBUTE));
  }
}

/**
 * Loads a language from the backend and applies its texts and text direction to the page.
 * @param {string} code
 */
async function setLanguage(code) {
  const locale = await fetchApi(`/api/locales/${encodeURIComponent(code)}`);
  strings = locale.strings;
  document.documentElement.lang = code;
  document.documentElement.dir = locale.direction;
  setSpeechLanguage(locale.speech);
  translatePage();
}

/**
 * Starts the page in the backend's default language. There is no language switch for
 * now (owner's decision: the game exists in Hebrew only, so a choice would be no choice);
 * English is a future feature in STEP.md.
 * @returns {Promise<{ current: string }>}
 */
export async function initI18n() {
  const { defaultLanguage } = await fetchApi('/api/config');
  await setLanguage(defaultLanguage);
  return { current: defaultLanguage };
}
