import express from 'express';

/**
 * Builds the HTTP app. The frontend lives on another origin (Vercel), so CORS is explicit and comes from config.
 * @param {{ config: import('./config/loadConfig.js').Config, locales: Record<string, import('./i18n/locales.js').Locale> }} deps
 * @returns {import('express').Express}
 */
export function createApp({ config, locales }) {
  const app = express();

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && config.allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    next();
  });

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.get('/api/languages', (req, res) => {
    const languages = Object.entries(locales).map(([code, { meta }]) => ({ code, ...meta }));
    res.json({ defaultLanguage: config.defaultLanguage, languages });
  });

  app.get('/api/locales/:lang', (req, res) => {
    const locale = Object.hasOwn(locales, req.params.lang) ? locales[req.params.lang] : null;
    if (!locale) return res.status(404).json({ error: 'unknown language' });
    res.json(locale);
  });

  return app;
}
