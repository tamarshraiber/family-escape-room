import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp } from '../src/app.js';
import { validConfig, enLocale, heLocale } from './helpers.js';

const ALLOWED = 'http://localhost:5173';
let server;
let base;

before(async () => {
  const app = createApp({ config: { ...validConfig, allowedOrigins: [ALLOWED] }, locales: { en: enLocale, he: heLocale } });
  server = createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://localhost:${server.address().port}`;
});

after(() => server.close());

test('health check responds', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.deepEqual(await res.json(), { ok: true });
});

test('CORS header is sent only to an allowed origin', async () => {
  const allowed = await fetch(`${base}/api/health`, { headers: { Origin: ALLOWED } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), ALLOWED);
  const other = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.example' } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);
});

test('languages endpoint lists name and direction from the locale files', async () => {
  const body = await (await fetch(`${base}/api/languages`)).json();
  assert.equal(body.defaultLanguage, 'en');
  assert.deepEqual(body.languages.find((l) => l.code === 'he'), { code: 'he', name: 'עברית', dir: 'rtl' });
});

test('locale endpoint serves a language and 404s an unknown one', async () => {
  const he = await fetch(`${base}/api/locales/he`);
  assert.equal((await he.json()).meta.dir, 'rtl');
  assert.equal((await fetch(`${base}/api/locales/fr`)).status, 404);
  assert.equal((await fetch(`${base}/api/locales/__proto__`)).status, 404);
});
