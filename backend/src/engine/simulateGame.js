/**
 * Plays a whole game with no screen, using made-up placeholder puzzles and a
 * fake clock. It proves the engine works end to end at every game length
 * before any real content or interface exists. The numbers of puzzles and
 * seconds below are simulation settings only, not game design: the real
 * per-stop puzzle list is decided in Stage 5.
 */

import { createGameSession, PHASES } from './gameSession.js';

const MS_PER_SECOND = 1000;

/**
 * @typedef {object} SimulationOptions
 * @property {number} rides                 How many rides the game has (the control room is added after them).
 * @property {number} durationSeconds
 * @property {{ turns: any, scoring: any, hints: any }} config
 * @property {number} [adults]
 * @property {number} [children]
 * @property {number} [puzzlesPerStop]
 * @property {number} [secondsPerPuzzle]    Fake time the family needs for one puzzle.
 * @property {number} [wrongAnswersPerPuzzle]
 * @property {number} [hintsPerPuzzle]      Hints the family asks for on every puzzle.
 * @property {import('./hintPolicy.js').HintPolicy} [hintPolicy]
 * @property {() => number} [random]
 */

/** A placeholder multiple-choice question whose right answer is always "right". */
function placeholderQuestion(id, hintCount) {
  return {
    id,
    type: 'multiple-choice',
    prompt: `Placeholder question ${id}`,
    options: [{ id: 'right', text: 'Right' }, { id: 'wrong', text: 'Wrong' }],
    correctOptionId: 'right',
    hints: Array.from({ length: hintCount }, (_, i) => `Hint ${i + 1} for ${id}`),
  };
}

/**
 * Runs one full game and returns what happened.
 * @param {SimulationOptions} options
 */
export function simulateGame({
  rides,
  durationSeconds,
  config,
  adults = 15,
  children = 5,
  puzzlesPerStop = 2,
  secondsPerPuzzle = 120,
  wrongAnswersPerPuzzle = 1,
  hintsPerPuzzle = 0,
  hintPolicy = { mode: 'on-request', maxHints: 1000 },
  random = Math.random,
}) {
  let time = 0;
  const advanceSeconds = (seconds) => { time += seconds * MS_PER_SECOND; };

  const players = [
    ...Array.from({ length: adults }, (_, i) => ({ id: `adult-${i + 1}`, role: 'adult' })),
    ...Array.from({ length: children }, (_, i) => ({ id: `child-${i + 1}`, role: 'child' })),
  ];
  const stopIds = [...Array.from({ length: rides }, (_, i) => `ride-${i + 1}`), 'control-room'];
  const stops = stopIds.map((stopId) => ({
    id: stopId,
    puzzles: Array.from({ length: puzzlesPerStop }, (_, i) => ({
      question: placeholderQuestion(`${stopId}-p${i + 1}`, hintsPerPuzzle),
      // The last puzzle of each stop is a child's turn, so every length exercises the scheduler.
      childTurn: children > 0 && i === puzzlesPerStop - 1,
    })),
  }));

  const session = createGameSession({
    id: `simulation-${rides}-rides`,
    stops,
    players,
    hintPolicy,
    durationSeconds,
    config,
    random,
    now: () => time,
  });

  const adultId = players[0].id;
  const phasesSeen = [];
  session.subscribe((event) => event.type === 'phase' && phasesSeen.push(event.phase));

  session.start();
  while (session.getPublicState().phase !== PHASES.FINISHED) {
    const state = session.getPublicState();
    if (state.phase !== PHASES.PUZZLE) {
      session.advance();
      continue;
    }
    // A child's turn is answered by that child; group puzzles by an adult.
    const answerer = state.childId ?? adultId;
    for (let i = 0; i < wrongAnswersPerPuzzle; i += 1) session.submitAnswer(answerer, 'wrong');
    for (let i = 0; i < hintsPerPuzzle; i += 1) session.requestHint();
    advanceSeconds(secondsPerPuzzle);
    session.submitAnswer(answerer, 'right');
  }

  return { phasesSeen, stopIds, ...session.getSummary() };
}
