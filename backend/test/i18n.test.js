import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadLocales, createTranslator } from '../src/i18n/locales.js';
import { makeTempDir, writeJsonFiles, enLocale, heLocale } from './helpers.js';

const UI_LOCALES_DIR = fileURLToPath(new URL('../../locales/', import.meta.url));

test('the shipped UI locales load, and he is RTL while en is LTR', async () => {
  const locales = await loadLocales(UI_LOCALES_DIR);
  assert.equal(locales.he.meta.dir, 'rtl');
  assert.equal(locales.en.meta.dir, 'ltr');
});

test('a language missing a key fails at load time', async () => {
  const dir = await makeTempDir();
  const { 'a.hello': _omitted, ...fewer } = heLocale.strings;
  await writeJsonFiles(dir, { 'en.json': enLocale, 'he.json': { ...heLocale, strings: fewer } });
  await assert.rejects(loadLocales(dir), /he is missing key "a\.hello"/);
});

test('translator fills params', async () => {
  const dir = await makeTempDir();
  await writeJsonFiles(dir, { 'en.json': enLocale, 'he.json': heLocale });
  const t = createTranslator(await loadLocales(dir), 'en');
  assert.equal(t('he', 'a.hello', { name: 'דנה' }), 'שלום דנה');
});

test('translator falls back to the default language, then to the key', () => {
  const t = createTranslator({ en: enLocale, he: { ...heLocale, strings: {} } }, 'en');
  assert.equal(t('he', 'a.title'), 'Title');
  assert.equal(t('en', 'missing.key'), 'missing.key');
  assert.equal(t('fr', 'a.title'), 'Title');
});
