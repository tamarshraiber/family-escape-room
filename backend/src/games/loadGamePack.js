import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadJson } from '../validation/loadJson.js';

// The fixed layout of a game pack, in one place.
const MANIFEST_FILE = 'manifest.json';
const STORY_FILE = 'story.json';
const LOCALES_FOLDER = 'locales';
const QUESTIONS_FOLDER = 'questions';

/**
 * @typedef {object} GamePack
 * @property {any} manifest
 * @property {any} story
 * @property {Record<string, any>} locales   language -> game texts
 * @property {Record<string, any>} questions language -> question bank (server only)
 */

/**
 * Loads one game's manifest and checks it is consistent with its folder.
 * @param {string} gamesDir
 * @param {string} folderName
 */
function loadManifest(gamesDir, folderName) {
  const manifest = loadJson(join(gamesDir, folderName, MANIFEST_FILE), 'manifest');
  if (manifest.id !== folderName) {
    throw new Error(`Game "${folderName}": manifest id "${manifest.id}" must match the folder name`);
  }
  if (!manifest.languages.includes(manifest.defaultLanguage)) {
    throw new Error(`Game "${folderName}": defaultLanguage "${manifest.defaultLanguage}" is not in its languages`);
  }
  return manifest;
}

/**
 * Lists all games for the hub (manifests only, so it stays cheap).
 * @param {string} gamesDir
 * @returns {any[]}
 */
export function listGames(gamesDir) {
  let folders;
  try {
    folders = readdirSync(gamesDir, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  } catch (error) {
    throw new Error(`Cannot read games folder "${gamesDir}": ${error.message}`);
  }
  return folders.map((folder) => loadManifest(gamesDir, folder.name));
}

/**
 * Loads a whole game pack. Every file is validated, and each language must provide the
 * title and description the manifest points to, so a missing translation fails at startup.
 * @param {string} gamesDir
 * @param {string} gameId
 * @returns {GamePack}
 */
export function loadGamePack(gamesDir, gameId) {
  const manifest = loadManifest(gamesDir, gameId);
  const gameDir = join(gamesDir, gameId);
  const story = loadJson(join(gameDir, STORY_FILE), 'story');

  const locales = {};
  const questions = {};
  for (const language of manifest.languages) {
    const locale = loadJson(join(gameDir, LOCALES_FOLDER, `${language}.json`), 'locale');
    for (const key of [manifest.titleKey, manifest.descriptionKey]) {
      if (!(key in locale.strings)) {
        throw new Error(`Game "${gameId}": language "${language}" is missing the text "${key}"`);
      }
    }
    locales[language] = locale;
    questions[language] = loadJson(join(gameDir, QUESTIONS_FOLDER, `${language}.json`), 'questions');
  }

  return { manifest, story, locales, questions };
}
