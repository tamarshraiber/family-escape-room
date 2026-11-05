import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { listLanguages, loadLocales } from '../src/i18n/locales.js';
import { makeTempDir, sample, writeJson } from './helpers.js';

describe('locales', () => {
  it('loads every language file, using the file name as the language code', () => {
    const dir = makeTempDir();
    writeJson(join(dir, 'he.json'), sample.locale('עברית', 'rtl', { hello: 'שלום' }));
    writeJson(join(dir, 'en.json'), sample.locale('English', 'ltr', { hello: 'Hello' }));

    const locales = loadLocales(dir);
    assert.deepEqual(Object.keys(locales).sort(), ['en', 'he']);
    assert.equal(locales.he.strings.hello, 'שלום');
  });

  it('lists languages with name and direction but without texts', () => {
    const dir = makeTempDir();
    writeJson(join(dir, 'he.json'), sample.locale('עברית', 'rtl', { hello: 'שלום' }));

    assert.deepEqual(listLanguages(loadLocales(dir)), [{ code: 'he', name: 'עברית', direction: 'rtl' }]);
  });

  it('adds a language by adding a file only', () => {
    const dir = makeTempDir();
    writeJson(join(dir, 'ar.json'), sample.locale('العربية', 'rtl'));
    assert.equal(loadLocales(dir).ar.direction, 'rtl');
  });

  it('fails when a language file breaks the rules', () => {
    const dir = makeTempDir();
    writeJson(join(dir, 'xx.json'), { name: 'X', strings: {} });
    assert.throws(() => loadLocales(dir), /xx\.json.*direction/s);
  });

  it('fails when the folder is empty or missing', () => {
    assert.throws(() => loadLocales(makeTempDir()), /No language files/);
    assert.throws(() => loadLocales(join(makeTempDir(), 'missing')), /Cannot read locales folder/);
  });
});
