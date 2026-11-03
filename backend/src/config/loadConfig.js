import { fileURLToPath } from 'node:url';
import { loadJson } from '../validation/loadJson.js';
import { validate } from '../validation/validator.js';

const DEFAULT_CONFIG_PATH = fileURLToPath(new URL('../../config/default.json', import.meta.url));

/**
 * @typedef {object} Config
 * @property {number} port
 * @property {string[]} allowedOrigins browsers allowed to call the API (the frontend's address)
 * @property {string} mediaBaseUrl
 * @property {string} defaultLanguage
 * @property {string[]} childLevels
 * @property {string[]} hintPolicies
 * @property {Record<string, number>} gameLengths minutes -> number of rides
 */

/**
 * Loads the config file, lets the hosting environment override deployment-specific values, validates the result.
 * @param {{ filePath?: string, env?: NodeJS.ProcessEnv }} [options]
 * @returns {Promise<Config>}
 */
export async function loadConfig({ filePath = DEFAULT_CONFIG_PATH, env = process.env } = {}) {
  const config = await loadJson(filePath, 'config');
  if (env.PORT) config.port = Number(env.PORT);
  if (env.ALLOWED_ORIGINS) config.allowedOrigins = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim());
  if (env.MEDIA_BASE_URL) config.mediaBaseUrl = env.MEDIA_BASE_URL;
  validate('config', config, 'config after environment overrides');
  return config;
}
