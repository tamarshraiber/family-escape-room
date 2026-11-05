import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isAbsolute, join } from 'node:path';
import { loadConfig } from '../src/config/loadConfig.js';
import { clone, makeTempDir, sample, writeJson } from './helpers.js';

function writeConfig(overrides = {}) {
  const configPath = join(makeTempDir(), 'config.json');
  writeJson(configPath, { ...clone(sample.config), ...overrides });
  return configPath;
}

describe('loadConfig', () => {
  it('loads the real default config', () => {
    const config = loadConfig({ env: {} });
    assert.equal(typeof config.port, 'number');
    assert.ok(Array.isArray(config.corsOrigins));
  });

  it('resolves folder settings to absolute paths', () => {
    const config = loadConfig({ configPath: writeConfig(), env: {} });
    assert.ok(isAbsolute(config.gamesDir));
    assert.ok(isAbsolute(config.localesDir));
  });

  it('lets environment variables override the file', () => {
    const config = loadConfig({
      configPath: writeConfig(),
      env: { PORT: '4000', CORS_ORIGINS: 'https://a.com, https://b.com', DEFAULT_LANGUAGE: 'en' },
    });
    assert.equal(config.port, 4000);
    assert.deepEqual(config.corsOrigins, ['https://a.com', 'https://b.com']);
    assert.equal(config.defaultLanguage, 'en');
  });

  it('ignores empty environment variables', () => {
    const config = loadConfig({ configPath: writeConfig(), env: { PORT: '' } });
    assert.equal(config.port, 3000);
  });

  it('fails clearly when the file is missing', () => {
    assert.throws(() => loadConfig({ configPath: join(makeTempDir(), 'missing.json'), env: {} }), /Cannot read config file/);
  });

  it('fails when a value from the environment is invalid', () => {
    assert.throws(() => loadConfig({ configPath: writeConfig(), env: { PORT: 'abc' } }), /port/);
  });

  it('fails when the file has a bad value', () => {
    assert.throws(() => loadConfig({ configPath: writeConfig({ corsOrigins: ['localhost'] }), env: {} }), /corsOrigins/);
  });
});
