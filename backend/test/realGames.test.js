import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config/loadConfig.js';
import { listGames, loadGamePack } from '../src/games/loadGamePack.js';
import { createSessionService } from '../src/sessions/sessionService.js';

// Checks the games that really ship in games/, so a typo in a question or a missing
// translation fails the test run and not a family's evening.
const config = loadConfig();
const manifests = listGames(config.gamesDir);

describe('the games in games/', () => {
  it('there is at least one', () => {
    assert.ok(manifests.length > 0);
  });

  for (const { id } of manifests) {
    describe(id, () => {
      const pack = loadGamePack(config.gamesDir, id);
      const service = createSessionService({ packs: { [id]: pack }, config });

      it('has a plan, so it can be played', () => {
        assert.ok(pack.plan, 'plan.json is missing');
      });

      for (const { minutes } of pack.manifest.lengths) {
        for (const language of pack.manifest.languages) {
          it(`can be created for ${minutes} minutes in ${language}`, () => {
            const setup = {
              gameId: id,
              language,
              minutes,
              adults: 2,
              children: [{ name: 'A', age: 8, level: 'easy' }],
              hintPolicy: { mode: 'on-request', maxHints: 3 },
            };
            assert.equal(service.create(setup).state.phase, 'lobby');
          });
        }
      }
    });
  }
});
