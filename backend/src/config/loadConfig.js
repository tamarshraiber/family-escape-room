import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertValid } from '../validation/validator.js';

const BACKEND_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_CONFIG_PATH = resolve(BACKEND_ROOT, 'config/default.json');

// Environment variable -> config key, so hosting (Render) can override settings without code changes.
const ENV_OVERRIDES = {
  PORT: { key: 'port', parse: Number },
  CORS_ORIGINS: { key: 'corsOrigins', parse: (value) => value.split(',').map((item) => item.trim()) },
  MEDIA_BASE_URL: { key: 'mediaBaseUrl', parse: String },
  IMAGE_BASE_URL: { key: 'imageBaseUrl', parse: String },
  MEDIA_DIR: { key: 'mediaDir', parse: String },
  GAMES_DIR: { key: 'gamesDir', parse: String },
  LOCALES_DIR: { key: 'localesDir', parse: String },
  DEFAULT_LANGUAGE: { key: 'defaultLanguage', parse: String },
};

// Folder settings are written relative to backend/, but the server may start from any folder.
const PATH_KEYS = ['gamesDir', 'localesDir', 'mediaDir'];

/**
 * @typedef {object} Config
 * @property {number} port
 * @property {string[]} corsOrigins
 * @property {string} mediaBaseUrl
 * @property {string} [imageBaseUrl]
 * @property {string} mediaDir
 * @property {import('../engine/childKeys.js').ChildKeySettings} childKeys
 * @property {string} gamesDir
 * @property {string} localesDir
 * @property {string} defaultLanguage
 * @property {{ baseWeight: number, fairnessBoost: number }} turns
 * @property {import("../engine/scoring.js").ScoringSettings} scoring
 * @property {number} tickSeconds
 * @property {import("../engine/hintPolicy.js").HintSettings} hints
 */

/**
 * Reads the default config file, applies environment overrides and resolves folder paths.
 * @param {{ configPath?: string, env?: Record<string, string | undefined> }} [options]
 * @returns {Config}
 */
export function loadConfig({ configPath = DEFAULT_CONFIG_PATH, env = process.env } = {}) {
  let config;
  try {
    config = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot read config file "${configPath}": ${error.message}`);
  }

  for (const [name, { key, parse }] of Object.entries(ENV_OVERRIDES)) {
    if (env[name] !== undefined && env[name] !== '') {
      config[key] = parse(env[name]);
    }
  }

  assertValid('config', config, 'Config');

  for (const key of PATH_KEYS) {
    config[key] = resolve(BACKEND_ROOT, config[key]);
  }

  return config;
}
