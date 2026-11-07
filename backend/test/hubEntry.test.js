import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadGamePack } from '../src/games/loadGamePack.js';
import { toHubEntry } from '../src/games/hubEntry.js';
import { makeTempDir, writeSampleGame } from './helpers.js';

describe('hub entry', () => {
  it('adds the title and description of every language to the manifest', () => {
    const gamesDir = makeTempDir();
    writeSampleGame(gamesDir);
    const entry = toHubEntry(loadGamePack(gamesDir, 'test-game'));
    assert.equal(entry.id, 'test-game');
    assert.deepEqual(entry.texts.he, { title: 'title-he', description: 'desc-he' });
    assert.deepEqual(entry.texts.en, { title: 'title-en', description: 'desc-en' });
    assert.equal(entry.playable, true);
  });

  it('marks a game without a plan as not playable yet', () => {
    const gamesDir = makeTempDir();
    writeSampleGame(gamesDir, 'test-game', { withPlan: false });
    assert.equal(toHubEntry(loadGamePack(gamesDir, 'test-game')).playable, false);
  });

  it('does not expose questions or answers', () => {
    const gamesDir = makeTempDir();
    writeSampleGame(gamesDir);
    const text = JSON.stringify(toHubEntry(loadGamePack(gamesDir, 'test-game')));
    assert.ok(!text.includes('correctOptionId'));
    assert.ok(!text.includes('acceptedAnswers'));
  });
});
