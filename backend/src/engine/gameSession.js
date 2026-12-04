/**
 * One running game: the state machine that walks the players through the intro,
 * every stop (rides in their fixed order, then the control room) and the ending.
 * It is server-authoritative and game-agnostic: the stops and their puzzles are
 * handed in as a plan, and nothing here knows about rides, characters or clues.
 *
 * Flow:  lobby -> intro -> [ arrival -> puzzle (one or more) -> departure ] per stop -> ending -> finished
 *
 * A puzzle may have locked pieces: before the group can answer it, a drawn child
 * answers one question per piece (the puzzle phase stays the same meanwhile).
 * Scenes (intro, arrival, departure, ending) are cinematic and skippable, so the
 * client just calls advance() when they end or are skipped. Puzzles move on only
 * by a correct answer. Correct answers never leave this module.
 */

import { puzzleRegistry } from '../puzzles/registry.js';
import { pickVariantIndex } from './childKeys.js';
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
 * @property {{ pieceId: string, variants: any[] }[]} [keys] Locked pieces in the order they are opened; each variant is the question for one age group, youngest first. With no children they are open from the start.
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
 * @param {(import('./playerStats.js').Player & { age?: number, level?: 'easy' | 'medium' | 'hard' })[]} options.players
 * @param {import('./hintPolicy.js').HintPolicy} options.hintPolicy  Chosen by the admin.
 * @param {number} options.durationSeconds   Length of the game (the riders' wait).
 * @param {{ turns: any, scoring: any, hints: any, childKeys: import('./childKeys.js').ChildKeySettings }} options.config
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
  /** How many of the current puzzle's locked pieces are open. */
  let openedKeys = 0;
  /** The child's question now on screen, or null while the group's own puzzle is on screen. */
  let keyQuestion = null;
  /** The locked piece the child's question on screen opens. */
  let askedKey = null;
  /** On-demand puzzles only: the pieces opened so far. They open when the scene needs them, not up front. */
  let openedPieces = new Set();
  /** The group puzzle's hints, kept while a child's question is on screen. */
  let stashedHints = [];
  /** @type {{ stopIndex: number, text: string }[]} Notes of the solved puzzles, for the journey log. */
  const journal = [];
  /** The winning answer of every solved group puzzle, by puzzle id, so a solved stop can be shown again from the map. */
  const winningAnswers = new Map();
  /** @type {{ hintNumber: number, text: string }[]} */
  let shownHints = [];
  /** @type {number | null} Frozen when the game finishes so the report never changes afterwards. */
  let finalSecondsRemaining = null;
  /** @type {Set<(event: object) => void>} */
  const listeners = new Set();

  const currentStop = () => stops[stopIndex];
  const currentPuzzle = () => currentStop().puzzles[puzzleIndex];

  const currentKeys = () => currentPuzzle().keys ?? [];
  /** An on-demand puzzle shows the group's puzzle at once and calls a child only when it needs a piece. */
  const isOnDemand = () => currentPuzzle().onDemand === true;
  const closedKeys = () => (isOnDemand() ? currentKeys().filter((key) => !openedPieces.has(key.pieceId)) : currentKeys().slice(openedKeys));
  /** What an answer or a hint refers to right now. */
  const activeQuestion = () => keyQuestion ?? currentPuzzle().question;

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

  /** Puts the current puzzle on screen, starting with its first locked piece if there is one. */
  function beginPuzzle() {
    // A game may have no children at all; then every piece is already open.
    openedKeys = scheduler ? 0 : currentKeys().length;
    if (isOnDemand()) {
      openedPieces = new Set(scheduler ? [] : currentKeys().map((key) => key.pieceId));
      presentGroupPuzzle();
    } else {
      presentStep();
    }
  }

  /** Puts the group's own puzzle on screen with its pieces still closed; children are called later, as the puzzle needs them. */
  function presentGroupPuzzle() {
    shownHints = [];
    currentChildId = null;
    keyQuestion = null;
    askedKey = null;
    const { question } = currentPuzzle();
    hints.startPuzzle(question.id, question.hints ?? []);
    enter(PHASES.PUZZLE);
  }

  /** Shows the next thing to solve: a child's question for a locked piece, or the group's puzzle. */
  function presentStep() {
    const { childTurn } = currentPuzzle();
    const key = currentKeys()[openedKeys];
    shownHints = [];
    currentChildId = null;
    keyQuestion = null;
    askedKey = key ?? null;
    // A game may have no children at all; then the puzzle is simply a group puzzle.
    if (scheduler && (key || (childTurn && currentKeys().length === 0))) currentChildId = scheduler.next();
    if (key) {
      const child = players.find((player) => player.id === currentChildId);
      keyQuestion = key.variants[pickVariantIndex(child, key.variants.length, config.childKeys)];
    }
    const active = activeQuestion();
    if (currentChildId) stats.recordTurn(currentChildId, active.id);
    hints.startPuzzle(active.id, active.hints ?? []);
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
    score.recordHint(hint.puzzleId, activeQuestion().hintCosts);
    shownHints.push({ hintNumber: hint.hintNumber, text: hint.text });
    emit({ type: 'hint', hintNumber: hint.hintNumber });
    return result;
  }

  /** The stops in play order: done, the one the players are at now, or still ahead. */
  function stopStatus(index) {
    const atStops = [PHASES.ARRIVAL, PHASES.PUZZLE, PHASES.DEPARTURE].includes(phase);
    const pastAll = [PHASES.ENDING, PHASES.FINISHED].includes(phase);
    if (pastAll || index < stopIndex || (index === stopIndex && phase === PHASES.DEPARTURE)) return 'done';
    if (atStops && index === stopIndex) return 'now';
    return 'ahead';
  }

  /**
   * The puzzle's locked pieces: a value is included only once the piece is open.
   * @param {Set<string>} [closed]  The pieces still closed; by default those of the puzzle on screen.
   */
  function publicLocks(question, closed = new Set(closedKeys().map((key) => key.pieceId))) {
    return Object.entries(question.pieces ?? {}).map(([pieceId, { label, piece }]) => ({
      id: pieceId,
      label,
      ...(closed.has(pieceId) ? {} : { value: piece.value }),
    }));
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
     * Opening a locked piece earns no points of its own: the puzzle's bonus does.
     * @returns {{ correct: boolean }}
     */
    submitAnswer(answer) {
      requirePhase(PHASES.PUZZLE, 'answer');
      const question = activeQuestion();
      const correct = registry.check(question, answer);
      emit({ type: 'answer', puzzleId: question.id, correct });
      if (!correct) return { correct };

      if (currentChildId) stats.recordUnlock(currentChildId, question.id);
      if (keyQuestion && isOnDemand()) {
        openedPieces.add(askedKey.pieceId);
        keyQuestion = null;
        askedKey = null;
        currentChildId = null;
        shownHints = stashedHints;
        hints.resume();
        return { correct };
      }
      if (keyQuestion) {
        openedKeys += 1;
        presentStep();
        return { correct };
      }
      score.recordPuzzleSolved(question.id);
      winningAnswers.set(question.id, answer);
      if (question.journal) journal.push({ stopIndex, text: question.journal });
      puzzleIndex += 1;
      if (puzzleIndex < currentStop().puzzles.length) beginPuzzle();
      else enter(PHASES.DEPARTURE);
      return { correct };
    },

    /**
     * A step in a scene puzzle: replays everything done so far and says where the team is.
     * Changes no game state, so it costs nothing and can be repeated.
     */
    sceneAct(log) {
      requirePhase(PHASES.PUZZLE, 'act in a scene');
      const result = registry.act(activeQuestion(), log);
      if (!result.ok) throw new Error(result.error);
      return { view: result.view };
    },

    /**
     * An on-demand puzzle needs one of its locked pieces now: a child is drawn and asked the
     * question for that piece. The group's puzzle waits, with its hints kept as they were.
     */
    callChild(pieceId) {
      requirePhase(PHASES.PUZZLE, 'call a child');
      if (!isOnDemand()) throw new Error('This puzzle opens its pieces by itself');
      if (keyQuestion) throw new Error('A child is already answering');
      const key = closedKeys().find((candidate) => candidate.pieceId === pieceId);
      if (!key) throw new Error(`Piece "${pieceId}" is not locked in this puzzle`);
      // With no children the pieces were open from the start, so a closed piece means there is a child to draw.
      currentChildId = scheduler.next();
      const child = players.find((player) => player.id === currentChildId);
      askedKey = key;
      keyQuestion = key.variants[pickVariantIndex(child, key.variants.length, config.childKeys)];
      stats.recordTurn(currentChildId, keyQuestion.id);
      hints.suspend();
      stashedHints = shownHints;
      shownHints = [];
      hints.startPuzzle(keyQuestion.id, keyQuestion.hints ?? []);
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
      if (phase !== PHASES.LOBBY) {
        state.journal = journal.map((entry) => entry.text);
        // The park map: where the players have been, where they are, and the journey log of each stop.
        state.stops = stops.map((stop, index) => ({
          id: stop.id,
          status: stopStatus(index),
          journal: journal.filter((entry) => entry.stopIndex === index).map((entry) => entry.text),
        }));
      }
      if (phase === PHASES.PUZZLE) {
        const { question } = currentPuzzle();
        state.puzzle = { ...registry.toPublic(question), locks: publicLocks(question) };
        if (keyQuestion) {
          state.keyTurn = {
            pieceId: askedKey.pieceId,
            number: (isOnDemand() ? openedPieces.size : openedKeys) + 1,
            count: currentKeys().length,
            question: registry.toPublic(keyQuestion),
          };
        }
        state.puzzleNumber = puzzleIndex + 1;
        state.puzzleCount = currentStop().puzzles.length;
        state.hints = shownHints.map((hint) => ({ ...hint }));
        if (currentChildId) state.childId = currentChildId;
      }
      if (phase === PHASES.FINISHED) state.summary = this.getSummary();
      return state;
    },

    /**
     * A solved stop, to look at again from the park map: each puzzle as the browser may see it,
     * with every piece open, and for a scene the screen as the team left it when they won.
     * Changes nothing, so it costs nothing. The winning answer itself never leaves the server.
     * @param {string} stopId
     */
    review(stopId) {
      const index = stops.findIndex((stop) => stop.id === stopId);
      if (index < 0) throw new Error(`Unknown stop "${stopId}"`);
      if (stopStatus(index) !== 'done') throw new Error(`Stop "${stopId}" is not solved yet`);
      return {
        stopId,
        puzzles: stops[index].puzzles.map(({ question }) => {
          const shown = { question: { ...registry.toPublic(question), locks: publicLocks(question, new Set()) } };
          // Only scenes are played in steps; their winning log rebuilds the screen they ended on.
          if (registry.get(question.type).act) shown.view = registry.act(question, winningAnswers.get(question.id)).view;
          if (question.journal) shown.journal = question.journal;
          return shown;
        }),
      };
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
  const checkQuestion = (question) => {
    if (!registry.has(question.type)) throw new Error(`Unknown puzzle type "${question.type}" in puzzle "${question.id}"`);
    const problem = registry.problem(question);
    if (problem) throw new Error(`Puzzle "${question.id}": ${problem}`);
    if (puzzleIds.has(question.id)) throw new Error(`Puzzle id "${question.id}" is used twice in one game`);
    puzzleIds.add(question.id);
  };
  for (const stop of stops) {
    for (const { question, keys = [] } of stop.puzzles) {
      checkQuestion(question);
      for (const { pieceId, variants } of keys) {
        if (!Object.hasOwn(question.pieces ?? {}, pieceId)) throw new Error(`Puzzle "${question.id}" has no piece "${pieceId}"`);
        if (variants.length === 0) throw new Error(`Puzzle "${question.id}", piece "${pieceId}" has no question`);
        variants.forEach(checkQuestion);
      }
    }
  }
}
