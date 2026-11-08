/**
 * One running game: the state machine that walks the players through the intro,
 * every stop (rides in their fixed order, then the control room) and the ending.
 * It is server-authoritative and game-agnostic: the stops and their puzzles are
 * handed in as a plan, and nothing here knows about rides, characters or clues.
 *
 * Flow:  lobby -> intro -> [ arrival -> puzzle (one or more) -> departure ] per stop -> ending -> finished
 *
 * Scenes (intro, arrival, departure, ending) are cinematic and skippable, so the
 * client just calls advance() when they end or are skipped. Puzzles move on only
 * by a correct answer. Correct answers never leave this module.
 */

import { puzzleRegistry } from '../puzzles/registry.js';
import { createChildScheduler } from './childScheduler.js';
import { createCountdown } from './countdown.js';
import { createHintPolicy } from './hintPolicy.js';
import { createPlayerStats } from './playerStats.js';
import { createScoreKeeper } from './scoring.js';

export const PHASES = Object.freeze({
  LOBBY: 'lobby',
  INTRO: 'intro',
  ARRIVAL: 'arrival',
  PUZZLE: 'puzzle',
  DEPARTURE: 'departure',
  ENDING: 'ending',
  FINISHED: 'finished',
});

/**
 * @typedef {object} PlanPuzzle
 * @property {any} question     A question from the bank (with its answers: server only).
 * @property {boolean} [childTurn] If true, a child is drawn for this puzzle ("<Name>, the team needs you!"). With no children in the game it is played as a normal group puzzle.
 */

/**
 * @typedef {object} PlanStop
 * @property {string} id         Matches the stop id in story.json.
 * @property {PlanPuzzle[]} puzzles
 */

/**
 * @param {object} options
 * @param {string} options.id
 * @param {PlanStop[]} options.stops          In play order; the control room is the last one.
 * @param {import('./playerStats.js').Player[]} options.players
 * @param {import('./hintPolicy.js').HintPolicy} options.hintPolicy  Chosen by the admin.
 * @param {number} options.durationSeconds   Length of the game (the riders' wait).
 * @param {{ turns: any, scoring: any, hints: any }} options.config
 * @param {ReturnType<import('../puzzles/registry.js').createRegistry>} [options.registry]
 * @param {() => number} [options.random]    For the child draw; a parameter so tests fix it.
 * @param {() => number} [options.now]       Milliseconds; a parameter so tests control time.
 */
export function createGameSession({
  id,
  stops,
  players,
  hintPolicy: hintChoice,
  durationSeconds,
  config,
  registry = puzzleRegistry,
  random = Math.random,
  now = Date.now,
}) {
  validatePlan(stops, registry);

  const childIds = players.filter((p) => p.role === 'child').map((p) => p.id);
  const countdown = createCountdown({ durationSeconds, now });
  const hints = createHintPolicy({ policy: hintChoice, settings: config.hints, now });
  const score = createScoreKeeper(config.scoring);
  const stats = createPlayerStats(players);
  const scheduler = childIds.length > 0 ? createChildScheduler({ childIds, settings: config.turns, random }) : null;

  let phase = PHASES.LOBBY;
  let stopIndex = 0;
  let puzzleIndex = 0;
  /** @type {string | null} */
  let currentChildId = null;
  /** @type {{ hintNumber: number, text: string }[]} */
  let shownHints = [];
  /** @type {number | null} Frozen when the game finishes so the report never changes afterwards. */
  let finalSecondsRemaining = null;
  /** @type {Set<(event: object) => void>} */
  const listeners = new Set();

  const currentStop = () => stops[stopIndex];
  const currentPuzzle = () => currentStop().puzzles[puzzleIndex];

  /** Tells every listener (a socket layer, a test) what just happened. */
  function emit(event) {
    for (const listener of listeners) listener({ sessionId: id, ...event });
  }

  /** @param {string} next */
  function enter(next) {
    phase = next;
    emit({ type: 'phase', phase });
  }

  function requirePhase(expected, action) {
    if (phase !== expected) throw new Error(`Cannot ${action} while the game is in "${phase}"`);
  }

  /** Puts the current puzzle on screen: reveals nothing, draws a child if this puzzle needs one. */
  function beginPuzzle() {
    const { question, childTurn } = currentPuzzle();
    shownHints = [];
    currentChildId = null;
    // A game may have no children at all; then the puzzle is simply a group puzzle.
    if (childTurn && scheduler) {
      currentChildId = scheduler.next();
      stats.recordTurn(currentChildId, question.id);
    }
    hints.startPuzzle(question.id, question.hints ?? []);
    enter(PHASES.PUZZLE);
  }

  /** Arrival scene is over: go to the stop's first puzzle, or straight to the departure scene. */
  function leaveArrival() {
    puzzleIndex = 0;
    if (currentStop().puzzles.length > 0) beginPuzzle();
    else enter(PHASES.DEPARTURE);
  }

  function finish() {
    finalSecondsRemaining = countdown.secondsRemaining();
    enter(PHASES.FINISHED);
  }

  /** @param {{ granted: boolean, hint?: any }} result */
  function chargeHint(result) {
    if (!result.granted) return result;
    const { hint } = result;
    score.recordHint(hint.puzzleId, currentPuzzle().question.hintCosts);
    shownHints.push({ hintNumber: hint.hintNumber, text: hint.text });
    emit({ type: 'hint', hintNumber: hint.hintNumber });
    return result;
  }

  return {
    id,

    /** Listen to what happens in this game. @returns {() => void} a function that stops listening */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** The group is ready: the clock starts and the story opens. */
    start() {
      requirePhase(PHASES.LOBBY, 'start the game');
      countdown.start();
      enter(PHASES.INTRO);
    },

    /** A scene ended or was skipped. Puzzles cannot be advanced: they need a correct answer. */
    advance() {
      switch (phase) {
        case PHASES.INTRO:
          stopIndex = 0;
          enter(PHASES.ARRIVAL);
          return;
        case PHASES.ARRIVAL:
          leaveArrival();
          return;
        case PHASES.DEPARTURE:
          if (stopIndex < stops.length - 1) {
            stopIndex += 1;
            enter(PHASES.ARRIVAL);
          } else {
            enter(PHASES.ENDING);
          }
          return;
        case PHASES.ENDING:
          finish();
          return;
        default:
          throw new Error(`Cannot advance while the game is in "${phase}"`);
      }
    },

    /**
     * The team answers the current puzzle. A wrong answer costs nothing.
     * Nobody is named: the unlock is credited to the child whose turn it is, and a
     * group puzzle belongs to the whole team (adults have no individual stats).
     * @returns {{ correct: boolean }}
     */
    submitAnswer(answer) {
      requirePhase(PHASES.PUZZLE, 'answer');
      const { question } = currentPuzzle();
      const correct = registry.check(question, answer);
      emit({ type: 'answer', puzzleId: question.id, correct });
      if (!correct) return { correct };

      score.recordPuzzleSolved(question.id);
      if (currentChildId) stats.recordUnlock(currentChildId, question.id);
      puzzleIndex += 1;
      if (puzzleIndex < currentStop().puzzles.length) beginPuzzle();
      else enter(PHASES.DEPARTURE);
      return { correct };
    },

    /** The family asks for a hint. Charged to the score when granted. */
    requestHint() {
      return chargeHint(hints.request());
    },

    /** Call regularly (for example once a second) so automatic hints can appear. */
    tick() {
      if (phase !== PHASES.PUZZLE) return { granted: false, reason: 'no-active-puzzle' };
      return chargeHint(hints.poll());
    },

    /** Everything a browser may see. No answers, no unrevealed hints. */
    getPublicState() {
      const state = { sessionId: id, phase, hintsUsed: hints.hintsUsedInGame(), hintPolicy: { ...hintChoice } };
      if (phase !== PHASES.LOBBY && phase !== PHASES.FINISHED) state.secondsRemaining = countdown.secondsRemaining();
      // The intro and the ending belong to no stop.
      if ([PHASES.ARRIVAL, PHASES.PUZZLE, PHASES.DEPARTURE].includes(phase)) {
        state.stopId = currentStop().id;
        state.stopNumber = stopIndex + 1;
        state.stopCount = stops.length;
      }
      if (phase === PHASES.PUZZLE) {
        const { question } = currentPuzzle();
        state.puzzle = registry.toPublic(question);
        state.puzzleNumber = puzzleIndex + 1;
        state.puzzleCount = currentStop().puzzles.length;
        state.hints = shownHints.map((hint) => ({ ...hint }));
        if (currentChildId) state.childId = currentChildId;
      }
      if (phase === PHASES.FINISHED) state.summary = this.getSummary();
      return state;
    },

    /** The itemized family report and the per-player stats. Only after the game is over. */
    getSummary() {
      requirePhase(PHASES.FINISHED, 'read the summary');
      return {
        report: score.buildReport({ secondsRemaining: finalSecondsRemaining }),
        players: stats.summary(),
      };
    },
  };
}

/** Rejects a broken plan at creation time, so it fails early and with a clear message. */
function validatePlan(stops, registry) {
  if (!Array.isArray(stops) || stops.length === 0) throw new Error('A game needs at least one stop');
  const puzzleIds = new Set();
  for (const stop of stops) {
    for (const { question } of stop.puzzles) {
      if (!registry.has(question.type)) throw new Error(`Unknown puzzle type "${question.type}" in puzzle "${question.id}"`);
      if (puzzleIds.has(question.id)) throw new Error(`Puzzle id "${question.id}" is used twice in one game`);
      puzzleIds.add(question.id);
    }
  }
}
