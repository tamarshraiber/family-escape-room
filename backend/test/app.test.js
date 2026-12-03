import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { clone, makeSampleService, sample, sampleSetup } from './helpers.js';

const ALLOWED_ORIGIN = 'http://localhost:5173';

describe('HTTP API', () => {
  const config = clone(sample.config);
  const locales = { he: sample.locale('עברית', 'rtl', { hello: 'שלום' }) };
  const games = [clone(sample.manifest)];
  let server;
  let baseUrl;

  before(async () => {
    const sessionService = await makeSampleService();
    server = createApp({ config, locales, games, sessionService }).listen(0);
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
    assert.deepEqual(Object.keys(body).sort(), ['defaultLanguage', 'mediaBaseUrl', 'rules']);
    assert.equal(body.mediaBaseUrl, '/media');
    assert.equal(body.defaultLanguage, 'he');
  });

  it('gives the instructions the real scoring and hint numbers from the config', async () => {
    const { rules } = await (await get('/config')).json();
    assert.equal(rules.scoring.puzzleBonus, 100);
    assert.deepEqual(rules.scoring.hintCosts, [10, 25, 50]);
    assert.deepEqual(rules.hints.defaultPolicy, { mode: 'on-request', maxHints: 5 });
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

  describe('sessions', () => {
    const post = (body, raw = false) => fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: raw ? body : JSON.stringify(body),
    });

    it('creates a game and returns its state without any answers', async () => {
      const response = await post(sampleSetup);
      assert.equal(response.status, 201);
      const body = await response.json();
      assert.equal(body.state.phase, 'lobby');
      assert.deepEqual(body.players.map((p) => p.id), ['child-1', 'child-2', 'adult-1', 'adult-2']);
      assert.ok(!JSON.stringify(body).includes('correctOptionId'));
    });

    it('reads the state of a created game and returns 404 for an unknown one', async () => {
      const { sessionId } = await (await post(sampleSetup)).json();
      assert.equal((await (await get(`/sessions/${sessionId}`)).json()).sessionId, sessionId);
      assert.equal((await get('/sessions/nope')).status, 404);
    });

    it('rejects a bad setup with 400 and a readable message', async () => {
      const response = await post({ ...sampleSetup, minutes: 7 });
      assert.equal(response.status, 400);
      assert.match((await response.json()).error, /7-minute/);
    });

    it('rejects a body that is not JSON with 400', async () => {
      assert.equal((await post('{not json', true)).status, 400);
    });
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
