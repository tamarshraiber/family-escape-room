import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { clone, sample } from './helpers.js';

const ALLOWED_ORIGIN = 'http://localhost:5173';

describe('HTTP API', () => {
  const config = clone(sample.config);
  const locales = { he: sample.locale('עברית', 'rtl', { hello: 'שלום' }) };
  const games = [clone(sample.manifest)];
  let server;
  let baseUrl;

  before(async () => {
    server = createApp({ config, locales, games }).listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://localhost:${server.address().port}/api`;
  });

  after(() => server.close());

  const get = (path, headers = {}) => fetch(baseUrl + path, { headers });

  it('answers the health check', async () => {
    const response = await get('/health');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });
  });

  it('exposes only the browser-safe settings', async () => {
    const body = await (await get('/config')).json();
    assert.deepEqual(body, { mediaBaseUrl: '/media', defaultLanguage: 'he' });
  });

  it('lists languages without their texts', async () => {
    assert.deepEqual(await (await get('/languages')).json(), [{ code: 'he', name: 'עברית', direction: 'rtl' }]);
  });

  it('serves one language and returns 404 for an unknown one', async () => {
    const found = await get('/locales/he');
    assert.equal((await found.json()).strings.hello, 'שלום');

    const missing = await get('/locales/xx');
    assert.equal(missing.status, 404);
    // Names that exist on every object must not count as languages.
    assert.equal((await get('/locales/constructor')).status, 404);
  });

  it('lists the games for the hub', async () => {
    const body = await (await get('/games')).json();
    assert.deepEqual(body.map((game) => game.id), ['test-game']);
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const response = await get('/nope');
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'Not found' });
  });

  describe('CORS', () => {
    it('allows an origin from the config', async () => {
      const response = await get('/health', { Origin: ALLOWED_ORIGIN });
      assert.equal(response.headers.get('access-control-allow-origin'), ALLOWED_ORIGIN);
    });

    it('does not allow any other origin', async () => {
      const response = await get('/health', { Origin: 'http://evil.example.com' });
      assert.equal(response.headers.get('access-control-allow-origin'), null);
    });

    it('answers a preflight request without content', async () => {
      const response = await fetch(`${baseUrl}/games`, { method: 'OPTIONS', headers: { Origin: ALLOWED_ORIGIN } });
      assert.equal(response.status, 204);
      assert.equal(response.headers.get('access-control-allow-origin'), ALLOWED_ORIGIN);
    });
  });
});
