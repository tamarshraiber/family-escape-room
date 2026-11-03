import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadGamePack } from '../src/games/loadGamePack.js';
import { ValidationError } from '../src/validation/validator.js';
import { makeTempDir, writeJsonFiles, samplePackFiles } from './helpers.js';

/** Writes the sample pack into <temp>/sample (folder name must equal the manifest id). */
async function writePack(mutate = () => {}) {
  const root = await makeTempDir();
  const files = samplePackFiles();
  mutate(files);
  const prefixed = Object.fromEntries(Object.entries(files).map(([name, data]) => [`sample/${name}`, data]));
  await writeJsonFiles(root, prefixed);
  return path.join(root, 'sample');
}

test('loads a valid game pack', async () => {
  const pack = await loadGamePack(await writePack());
  assert.equal(pack.manifest.id, 'sample');
  assert.equal(pack.story.stops.length, 1);
  assert.deepEqual(Object.keys(pack.questions), ['en', 'he']);
});

test('rejects a manifest id that differs from the folder name', async () => {
  const dir = await writePack((files) => {
    files['manifest.json'].id = 'other';
  });
  await assert.rejects(loadGamePack(dir), /must equal the folder name/);
});

test('rejects a story key missing from a language', async () => {
  const dir = await writePack((files) => {
    files['story.json'].finale.textKey = 'no.such.key';
  });
  await assert.rejects(loadGamePack(dir), /missing story key "no\.such\.key"/);
});

test('rejects a declared language without a locale file', async () => {
  const dir = await writePack((files) => {
    files['manifest.json'].languages = ['en', 'he', 'fr'];
  });
  await assert.rejects(loadGamePack(dir), /no locale file for declared language "fr"/);
});

test('rejects an invalid question bank with the file path in the message', async () => {
  const dir = await writePack((files) => {
    files['questions/en.json'] = [{ id: 'q1' }];
  });
  await assert.rejects(loadGamePack(dir), (err) => err instanceof ValidationError && err.message.includes('en.json'));
});
