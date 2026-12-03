import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { after } from 'node:test';

/** Valid example data for each schema. Tests copy and break these on purpose. */
export const sample = {
  config: {
    port: 3000,
    corsOrigins: ['http://localhost:5173'],
    mediaBaseUrl: '/media',
    mediaDir: '../images/media',
    childKeys: { ageBands: [4, 6, 8], levelShift: { easy: -1, medium: 0, hard: 1 } },
    gamesDir: '../games',
    localesDir: '../locales',
    defaultLanguage: 'he',
    turns: { baseWeight: 1, fairnessBoost: 1 },
    tickSeconds: 1,
    hints: { autoFirstAfterSeconds: 90, autoRepeatSeconds: 60, defaultPolicy: { mode: 'on-request', maxHints: 5 } },
    scoring: { puzzleBonus: 100, timeBonus: { points: 1, perSeconds: 10 }, hintCosts: [10, 25, 50], overrunPenaltyPerMinute: 20 },
  },
  manifest: {
    id: 'test-game',
    titleKey: 'game.title',
    descriptionKey: 'game.description',
    languages: ['he', 'en'],
    defaultLanguage: 'he',
    lengths: [{ minutes: 45, rides: 1 }],
  },
  story: {
    intro: { textKey: 'story.intro' },
    rides: [
      {
        id: 'ride-one',
        titleKey: 'ride.one',
        arrival: { textKey: 'ride.one.arrival', media: { type: 'video', path: 'clips/one.mp4' } },
        departure: { textKey: 'ride.one.departure' },
      },
    ],
    controlRoom: {
      id: 'control-room',
      titleKey: 'room.title',
      arrival: { textKey: 'room.arrival' },
      departure: { textKey: 'room.departure' },
    },
    ending: { textKey: 'story.ending' },
  },
  questions: {
    questions: [
      { id: 'q-input', type: 'input', prompt: 'How many?', acceptedAnswers: ['7', 'seven'] },
      {
        id: 'q-choice',
        type: 'multiple-choice',
        prompt: 'Which one?',
        options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }],
        correctOptionId: 'a',
      },
    ],
  },
  plan: {
    stops: [
      { id: 'ride-one', puzzles: [{ questionId: 'q-choice' }] },
      { id: 'control-room', puzzles: [{ questionId: 'q-input', childTurn: true }] },
    ],
  },
  locale: (name, direction, strings = {}) => ({ name, direction, strings }),
  piece: { type: 'digit', value: '7' },
};

/** A valid setup request for the sample game, to copy and break. */
export const sampleSetup = {
  gameId: 'test-game',
  language: 'en',
  minutes: 45,
  adults: 2,
  children: [{ name: 'Noa', age: 8, level: 'easy' }, { name: 'Omer', age: 10, level: 'medium' }],
  hintPolicy: { mode: 'on-request', maxHints: 3 },
};

/** Loads the sample game from a temp folder and builds a session service around it. */
export async function makeSampleService(overrides = {}) {
  const { loadGamePack } = await import('../src/games/loadGamePack.js');
  const { createSessionService } = await import('../src/sessions/sessionService.js');
  const gamesDir = makeTempDir();
  writeSampleGame(gamesDir);
  const packs = { 'test-game': loadGamePack(gamesDir, 'test-game') };
  return createSessionService({ packs, config: sample.config, ...overrides });
}

/** Deep copy, so a test can break a sample without affecting other tests. */
export function clone(value) {
  return structuredClone(value);
}

/** Creates a temporary folder that is removed when the current test file finishes. */
export function makeTempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'escape-room-test-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Writes a JSON file, creating its folders. */
export function writeJson(filePath, data) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(data, null, 2));
}

/**
 * Writes a complete, valid game pack (he + en) under gamesDir/<id>.
 * @returns {string} the game's folder
 */
export function writeSampleGame(gamesDir, id = sample.manifest.id, { withPlan = true } = {}) {
  const gameDir = join(gamesDir, id);
  writeJson(join(gameDir, 'manifest.json'), { ...clone(sample.manifest), id });
  writeJson(join(gameDir, 'story.json'), sample.story);
  if (withPlan) writeJson(join(gameDir, 'plan.json'), sample.plan);
  for (const [language, direction] of [['he', 'rtl'], ['en', 'ltr']]) {
    writeJson(
      join(gameDir, 'locales', `${language}.json`),
      sample.locale(language, direction, { 'game.title': `title-${language}`, 'game.description': `desc-${language}` }),
    );
    writeJson(join(gameDir, 'questions', `${language}.json`), sample.questions);
  }
  return gameDir;
}
