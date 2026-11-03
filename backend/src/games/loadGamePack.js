import path from 'node:path';
import { loadJson } from '../validation/loadJson.js';
import { loadLocales } from '../i18n/locales.js';
import { ValidationError } from '../validation/validator.js';

/**
 * @typedef {object} GamePack
 * @property {any} manifest
 * @property {any} story
 * @property {Record<string, import('../i18n/locales.js').Locale>} locales game texts per language
 * @property {Record<string, any[]>} questions question bank per language
 */

/**
 * Loads and validates one game data pack: games/<id>/{manifest.json, story.json, locales/, questions/<lang>.json}.
 * The engine never knows what a game contains, it only receives this validated pack.
 * @param {string} gameDir
 * @returns {Promise<GamePack>}
 */
export async function loadGamePack(gameDir) {
  const manifest = await loadJson(path.join(gameDir, 'manifest.json'), 'manifest');
  if (manifest.id !== path.basename(gameDir)) {
    throw new ValidationError(gameDir, [`manifest id "${manifest.id}" must equal the folder name`]);
  }
  const story = await loadJson(path.join(gameDir, 'story.json'), 'story');
  const locales = await loadLocales(path.join(gameDir, 'locales'));

  const questions = {};
  for (const lang of manifest.languages) {
    if (!locales[lang]) throw new ValidationError(gameDir, [`no locale file for declared language "${lang}"`]);
    questions[lang] = await loadJson(path.join(gameDir, 'questions', `${lang}.json`), 'questions');
  }
  assertStoryKeysExist(gameDir, story, locales, manifest.languages);
  return { manifest, story, locales, questions };
}

/**
 * Every text key the story uses must exist in every language of the game.
 */
function assertStoryKeysExist(gameDir, story, locales, languages) {
  const keys = [
    story.intro.textKey,
    story.finale.textKey,
    ...story.stops.flatMap((stop) => [stop.titleKey, stop.scene.textKey]),
  ];
  const problems = [];
  for (const lang of languages) {
    for (const key of keys) {
      if (!(key in locales[lang].strings)) problems.push(`${lang} locale is missing story key "${key}"`);
    }
  }
  if (problems.length) throw new ValidationError(gameDir, problems);
}
