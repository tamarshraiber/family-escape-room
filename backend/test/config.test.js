import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadConfig } from '../src/config/loadConfig.js';
import { ValidationError } from '../src/validation/validator.js';
import { makeTempDir, writeJsonFiles, validConfig } from './helpers.js';

test('the shipped default config is valid', async () => {
  const config = await loadConfig({ env: {} });
  assert.deepEqual(config.gameLengths, { 45: 4, 60: 6, 90: 8 });
});

test('environment variables override deployment values', async () => {
  const env = { PORT: '8080', ALLOWED_ORIGINS: 'https://a.vercel.app, https://b.com', MEDIA_BASE_URL: 'https://cdn.example/m' };
  const config = await loadConfig({ env });
  assert.equal(config.port, 8080);
  assert.deepEqual(config.allowedOrigins, ['https://a.vercel.app', 'https://b.com']);
  assert.equal(config.mediaBaseUrl, 'https://cdn.example/m');
});

test('a bad environment override is rejected', async () => {
  await assert.rejects(loadConfig({ env: { PORT: 'abc' } }), ValidationError);
});

test('a missing required field is reported by name', async () => {
  const dir = await makeTempDir();
  const { port, ...withoutPort } = validConfig;
  await writeJsonFiles(dir, { 'c.json': withoutPort });
  await assert.rejects(loadConfig({ filePath: path.join(dir, 'c.json'), env: {} }), /port/);
});

test('a non-numeric game length key is rejected', async () => {
  const dir = await makeTempDir();
  await writeJsonFiles(dir, { 'c.json': { ...validConfig, gameLengths: { long: 4 } } });
  await assert.rejects(loadConfig({ filePath: path.join(dir, 'c.json'), env: {} }), ValidationError);
});

test('a missing file gives a readable error', async () => {
  await assert.rejects(loadConfig({ filePath: '/no/such/config.json', env: {} }), /cannot read file/);
});
