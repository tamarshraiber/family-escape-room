import express from 'express';
import { listLanguages } from './i18n/locales.js';

const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;
const API_PREFIX = '/api';

/**
 * Allows browser calls only from the origins in the config (the frontend's address).
 * @param {string[]} allowedOrigins
 * @returns {import('express').RequestHandler}
 */
function corsFromConfig(allowedOrigins) {
  return (req, res, next) => {
    const { origin } = req.headers;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(HTTP_NO_CONTENT);
      return;
    }
    next();
  };
}

/**
 * Builds the HTTP API. Everything it serves is passed in, so it holds no global state
 * and tests can build it with small fake data.
 * @param {{ config: import('./config/loadConfig.js').Config, locales: Record<string, any>, games: any[] }} deps
 * @returns {import('express').Express}
 */
export function createApp({ config, locales, games }) {
  const app = express();
  app.use(corsFromConfig(config.corsOrigins));

  app.get(`${API_PREFIX}/health`, (req, res) => {
    res.json({ status: 'ok' });
  });

  // Only what the browser needs: never paths, origins or anything secret.
  app.get(`${API_PREFIX}/config`, (req, res) => {
    res.json({ mediaBaseUrl: config.mediaBaseUrl, defaultLanguage: config.defaultLanguage });
  });

  app.get(`${API_PREFIX}/languages`, (req, res) => {
    res.json(listLanguages(locales));
  });

  app.get(`${API_PREFIX}/locales/:language`, (req, res) => {
    const locale = Object.hasOwn(locales, req.params.language) ? locales[req.params.language] : undefined;
    if (!locale) {
      res.status(HTTP_NOT_FOUND).json({ error: `Unknown language "${req.params.language}"` });
      return;
    }
    res.json(locale);
  });

  app.get(`${API_PREFIX}/games`, (req, res) => {
    res.json(games);
  });

  app.use((req, res) => {
    res.status(HTTP_NOT_FOUND).json({ error: 'Not found' });
  });

  // Four arguments is how Express recognises an error handler.
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    console.error(error);
    res.status(HTTP_SERVER_ERROR).json({ error: 'Internal server error' });
  });

  return app;
}
