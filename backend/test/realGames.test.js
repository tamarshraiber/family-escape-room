import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { findSolution } from '../src/puzzles/lights.js';
import { loadConfig } from '../src/config/loadConfig.js';
import { buildPlan } from '../src/games/buildPlan.js';
import { listGames, loadGamePack } from '../src/games/loadGamePack.js';
import { createSessionService } from '../src/sessions/sessionService.js';

// Checks the games that really ship in games/, so a typo in a question or a missing
// translation fails the test run and not a family's evening.
const config = loadConfig();
const manifests = listGames(config.gamesDir);

/** How to answer each puzzle type correctly, taken from the bank itself. */
const SOLVE = {
  'multiple-choice': (question) => question.correctOptionId,
  input: (question) => question.acceptedAnswers[0],
  order: (question) => question.correctOrder.join(),
  dials: (question) => question.correctValues.join(),
  lights: (question) => findSolution(question).join(),
  scene: (question) => question.walkthrough.join(';'),
  'number-letters': (question) => `${question.numbers.join()}|${question.word}`,
};

/** Plays a whole game with correct answers and returns how many answers it took. */
function playThrough(session, bank) {
  const byId = new Map(bank.questions.map((question) => [question.id, question]));
  session.start();
  let answers = 0;
  for (let step = 0; step < 1000; step += 1) {
    const state = session.getPublicState();
    if (state.phase === 'finished') return answers;
    if (state.phase !== 'puzzle') {
      session.advance();
      continue;
    }
    // An on-demand puzzle starts with its pieces closed; the scene calls a child for each when it needs it.
    const closedPiece = state.keyTurn ? null : state.puzzle.locks?.find((lock) => lock.value === undefined);
    if (closedPiece) {
      session.callChild(closedPiece.id);
      continue;
    }
    const question = byId.get(state.keyTurn?.question.id ?? state.puzzle.id);
    assert.equal(session.submitAnswer(SOLVE[question.type](question)).correct, true, `cannot solve ${question.id}`);
    answers += 1;
  }
  throw new Error('the game never finished');
}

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

      it('has a text for every key its story uses, in every language', () => {
        const { intro, rides, controlRoom, ending } = pack.story;
        const stops = [...rides, controlRoom];
        const keys = [intro.textKey, ending.textKey, ...stops.flatMap((s) => [s.titleKey, s.arrival.textKey, s.departure.textKey])];
        for (const language of pack.manifest.languages) {
          for (const key of keys) assert.ok(key in pack.locales[language].strings, `${language} lacks ${key}`);
        }
      });

      for (const { minutes, rides } of pack.manifest.lengths) {
        for (const language of pack.manifest.languages) {
          for (const children of [0, 2]) {
            it(`can be played to the end: ${minutes} minutes, ${language}, ${children} children`, () => {
              const setup = {
                gameId: id,
                language,
                minutes,
                adults: 2,
                children: [{ name: 'A', age: 4, level: 'easy' }, { name: 'B', age: 10, level: 'hard' }].slice(0, children),
                hintPolicy: { mode: 'on-request', maxHints: 3 },
              };
              const { sessionId, state } = service.create(setup);
              assert.equal(state.phase, 'lobby');
              const plan = buildPlan(pack, { language, rides });
              const puzzles = plan.flatMap((stop) => stop.puzzles);
              const expected = puzzles.length + (children > 0 ? puzzles.flatMap((puzzle) => puzzle.keys).length : 0);
              assert.equal(playThrough(service.get(sessionId), pack.questions[language]), expected);
            });
          }

          it(`every version of every child question can be solved: ${minutes} minutes, ${language}`, () => {
            const bank = new Map(pack.questions[language].questions.map((question) => [question.id, question]));
            for (const stop of pack.plan.stops) {
              for (const { questionId, keys = [] } of stop.puzzles) {
                for (const { pieceId, questionIds } of keys) {
                  const { value } = bank.get(questionId).pieces[pieceId].piece;
                  for (const variantId of questionIds) {
                    const question = bank.get(variantId);
                    // A typed answer must accept the very word that appears when the lock opens.
                    if (question.type === 'input') assert.ok(question.acceptedAnswers.includes(value), `${variantId} refuses ${value}`);
                  }
                }
              }
            }
          });
        }
      }
    });
  }
});
