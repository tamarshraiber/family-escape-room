import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadJson } from '../validation/loadJson.js';

// The fixed layout of a game pack, in one place.
const MANIFEST_FILE = 'manifest.json';
const STORY_FILE = 'story.json';
const PLAN_FILE = 'plan.json';
const LOCALES_FOLDER = 'locales';
const QUESTIONS_FOLDER = 'questions';

/**
 * @typedef {object} GamePack
 * @property {any} manifest
 * @property {any} story
 * @property {Record<string, any>} locales   language -> game texts
 * @property {Record<string, any>} questions language -> question bank (server only)
 * @property {any | null} plan      Which questions each stop plays (temporary, optional); null if the game has none yet
 */

/**
 * The plan must cover exactly the stops of the story, and every question it names must exist
 * in every language, so a typo fails at startup and not in the middle of a game.
 * @param {string} gameId
 * @param {any} plan
 * @param {any} story
 * @param {Record<string, any>} questions
 */
function checkPlan(gameId, plan, story, questions) {
  const storyStopIds = [...story.rides.map((ride) => ride.id), story.controlRoom.id];
  const planStopIds = plan.stops.map((stop) => stop.id);
  if (planStopIds.length !== storyStopIds.length || !storyStopIds.every((id) => planStopIds.includes(id))) {
    throw new Error(`Game "${gameId}": plan.json must list exactly the stops of story.json (${storyStopIds.join(', ')})`);
  }
  if (new Set(planStopIds).size !== planStopIds.length) {
    throw new Error(`Game "${gameId}": plan.json lists a stop twice`);
  }
  for (const [language, bank] of Object.entries(questions)) {
    const known = new Map(bank.questions.map((question) => [question.id, question]));
    const requireQuestion = (questionId) => {
      if (!known.has(questionId)) {
        throw new Error(`Game "${gameId}": plan.json uses question "${questionId}" which is missing in language "${language}"`);
      }
    };
    for (const stop of plan.stops) {
      for (const { questionId, keys = [] } of stop.puzzles) {
        requireQuestion(questionId);
        for (const { pieceId, questionIds } of keys) {
          questionIds.forEach(requireQuestion);
          if (!Object.hasOwn(known.get(questionId).pieces ?? {}, pieceId)) {
            throw new Error(`Game "${gameId}": question "${questionId}" has no piece "${pieceId}" in language "${language}"`);
          }
        }
      }
    }
  }
}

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

  let plan = null;
  if (existsSync(join(gameDir, PLAN_FILE))) {
    plan = loadJson(join(gameDir, PLAN_FILE), 'plan');
    checkPlan(gameId, plan, story, questions);
  }

  return { manifest, story, locales, questions, plan };
}
