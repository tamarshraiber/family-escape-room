import express from 'express';
import { listLanguages } from './i18n/locales.js';
import { SetupError } from './sessions/sessionService.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;
const API_PREFIX = '/api';
// A setup request is tiny; a small limit keeps junk out.
const JSON_BODY_LIMIT = '20kb';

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
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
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
 * @param {{ config: import('./config/loadConfig.js').Config, locales: Record<string, any>, games: any[], sessionService: ReturnType<typeof import('./sessions/sessionService.js').createSessionService> }} deps
 * @returns {import('express').Express}
 */
export function createApp({ config, locales, games, sessionService }) {
  const app = express();
  app.use(corsFromConfig(config.corsOrigins));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  // The owner's clips and images, when this server is the one that holds them
  // (a full address in mediaBaseUrl means they live elsewhere). A missing file
  // or folder is simply "not found", and the screen shows a placeholder.
  if (config.mediaBaseUrl.startsWith('/')) {
    app.use(config.mediaBaseUrl, express.static(config.mediaDir, { index: false }));
  }

  app.get(`${API_PREFIX}/health`, (req, res) => {
    res.json({ status: 'ok' });
  });

  // Only what the browser needs: never paths, origins or anything secret.
  app.get(`${API_PREFIX}/config`, (req, res) => {
    // rules: the numbers the instructions window shows, so it always matches the real scoring.
    res.json({
      mediaBaseUrl: config.mediaBaseUrl,
      imageBaseUrl: config.imageBaseUrl,
      defaultLanguage: config.defaultLanguage,
      rules: { scoring: config.scoring, hints: config.hints },
    });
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

  // Starts a new game from the admin setup. Answers are never part of the reply.
  app.post(`${API_PREFIX}/sessions`, (req, res) => {
    try {
      res.status(HTTP_CREATED).json(sessionService.create(req.body));
    } catch (error) {
      if (!(error instanceof SetupError)) throw error;
      res.status(HTTP_BAD_REQUEST).json({ error: error.message });
    }
  });

  app.get(`${API_PREFIX}/sessions/:id`, (req, res) => {
    const state = sessionService.stateOf(req.params.id);
    if (!state) {
      res.status(HTTP_NOT_FOUND).json({ error: 'Unknown session' });
      return;
    }
    res.json(state);
  });

  app.use((req, res) => {
    res.status(HTTP_NOT_FOUND).json({ error: 'Not found' });
  });

  // Four arguments is how Express recognises an error handler.
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      res.status(HTTP_BAD_REQUEST).json({ error: 'The request body is not valid JSON' });
      return;
    }
    console.error(error);
    res.status(HTTP_SERVER_ERROR).json({ error: 'Internal server error' });
  });

  return app;
}
