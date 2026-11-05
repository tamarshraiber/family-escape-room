import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { listGames, loadGamePack } from '../src/games/loadGamePack.js';
import { clone, makeTempDir, sample, writeJson, writeSampleGame } from './helpers.js';

describe('game packs', () => {
  it('loads a whole game: manifest, story, texts and questions per language', () => {
    const gamesDir = makeTempDir();
    writeSampleGame(gamesDir);

    const pack = loadGamePack(gamesDir, 'test-game');
    assert.equal(pack.manifest.id, 'test-game');
    assert.equal(pack.story.rides.length, 1);
    assert.equal(pack.locales.he.strings['game.title'], 'title-he');
    assert.equal(pack.questions.en.questions.length, 2);
  });

  it('lists all games for the hub without any engine change', () => {
    const gamesDir = makeTempDir();
    writeSampleGame(gamesDir, 'first-game');
    writeSampleGame(gamesDir, 'second-game');

    const ids = listGames(gamesDir).map((manifest) => manifest.id).sort();
    assert.deepEqual(ids, ['first-game', 'second-game']);
  });

  it('fails when the manifest id does not match the folder name', () => {
    const gamesDir = makeTempDir();
    const gameDir = writeSampleGame(gamesDir);
    writeJson(join(gameDir, 'manifest.json'), { ...clone(sample.manifest), id: 'other-name' });
    assert.throws(() => loadGamePack(gamesDir, 'test-game'), /must match the folder name/);
  });

  it('fails when the default language is not one of the languages', () => {
    const gamesDir = makeTempDir();
    const gameDir = writeSampleGame(gamesDir);
    writeJson(join(gameDir, 'manifest.json'), { ...clone(sample.manifest), defaultLanguage: 'fr' });
    assert.throws(() => loadGamePack(gamesDir, 'test-game'), /defaultLanguage "fr"/);
  });

  it('fails when a language is missing the title the manifest points to', () => {
    const gamesDir = makeTempDir();
    const gameDir = writeSampleGame(gamesDir);
    writeJson(join(gameDir, 'locales', 'en.json'), sample.locale('English', 'ltr', { 'game.title': 'x' }));
    assert.throws(() => loadGamePack(gamesDir, 'test-game'), /"en" is missing the text "game.description"/);
  });

  it('fails when a required file is missing', () => {
    const gamesDir = makeTempDir();
    const gameDir = writeSampleGame(gamesDir);
    rmSync(join(gameDir, 'story.json'));
    assert.throws(() => loadGamePack(gamesDir, 'test-game'), /story\.json/);
  });

  it('fails when a file breaks its schema, naming the file', () => {
    const gamesDir = makeTempDir();
    const gameDir = writeSampleGame(gamesDir);
    writeJson(join(gameDir, 'questions', 'he.json'), { questions: [] });
    assert.throws(() => loadGamePack(gamesDir, 'test-game'), /he\.json/);
  });

  it('fails clearly when the games folder is missing', () => {
    assert.throws(() => listGames(join(makeTempDir(), 'missing')), /Cannot read games folder/);
  });
});
