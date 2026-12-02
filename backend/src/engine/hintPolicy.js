/**
 * Decides when a hint may be shown. The admin picks the mode and a limit for
 * the whole game; config holds the timing of automatic hints. This module only
 * decides and hands out the hint text: charging the family for it is the score
 * keeper's job, so the caller records every granted hint there.
 */

export const HINT_MODES = Object.freeze({ OFF: 'off', ON_REQUEST: 'on-request', AUTOMATIC: 'automatic' });

/**
 * @typedef {object} HintSettings   From config.
 * @property {number} autoFirstAfterSeconds
 * @property {number} autoRepeatSeconds
 */

/**
 * @typedef {object} HintPolicy     Chosen by the admin for one game.
 * @property {'off' | 'on-request' | 'automatic'} mode
 * @property {number} maxHints      Most hints the whole game may use.
 */

/**
 * @typedef {object} GrantedHint
 * @property {string} puzzleId
 * @property {number} hintNumber    1 for the first hint of this puzzle.
 * @property {string} text
 */

/** @typedef {{ granted: true, hint: GrantedHint } | { granted: false, reason: string }} HintResult */

const DENIED = Object.freeze({
  NO_PUZZLE: 'no-active-puzzle',
  OFF: 'hints-off',
  NOT_ON_REQUEST: 'automatic-only',
  LIMIT: 'game-limit-reached',
  NO_MORE: 'no-more-hints',
  NOT_YET: 'not-yet',
});

/**
 * @param {{ policy: HintPolicy, settings: HintSettings, now?: () => number }} options
 *   `now` returns milliseconds; it is a parameter so tests control time.
 */
export function createHintPolicy({ policy, settings, now = Date.now }) {
  if (!Object.values(HINT_MODES).includes(policy.mode)) throw new Error(`Unknown hint mode "${policy.mode}"`);
  if (!Number.isInteger(policy.maxHints) || policy.maxHints < 0) throw new Error('maxHints must be a whole number, 0 or more');

  /** @type {{ puzzleId: string, hints: string[], given: number, lastEventAt: number } | null} */
  let active = null;
  let usedInGame = 0;
  /** Puzzles put on hold while a smaller one (a child's question) is on screen. */
  const onHold = [];

  /** @returns {HintResult} */
  function grant() {
    const hintNumber = active.given + 1;
    active.given = hintNumber;
    active.lastEventAt = now();
    usedInGame += 1;
    return { granted: true, hint: { puzzleId: active.puzzleId, hintNumber, text: active.hints[hintNumber - 1] } };
  }

  /** The reasons that block a hint in every mode; null when a hint could be given. */
  function blockedReason() {
    if (!active) return DENIED.NO_PUZZLE;
    if (policy.mode === HINT_MODES.OFF) return DENIED.OFF;
    if (usedInGame >= policy.maxHints) return DENIED.LIMIT;
    if (active.given >= active.hints.length) return DENIED.NO_MORE;
    return null;
  }

  return {
    /** A new puzzle is on screen; its hints are revealed in order. */
    startPuzzle(puzzleId, hints = []) {
      active = { puzzleId, hints, given: 0, lastEventAt: now() };
    },

    /** Another puzzle is about to take the screen for a while; keep this one's hints as they are. */
    suspend() {
      onHold.push(active);
    },

    /** The interrupting puzzle is done: the held one continues where it stopped, with its timer restarted. */
    resume() {
      active = onHold.pop() ?? null;
      if (active) active.lastEventAt = now();
    },

    /** The family asked for a hint. @returns {HintResult} */
    request() {
      const reason = blockedReason();
      if (reason) return { granted: false, reason };
      if (policy.mode === HINT_MODES.AUTOMATIC) return { granted: false, reason: DENIED.NOT_ON_REQUEST };
      return grant();
    },

    /** Called regularly in automatic mode: gives a hint once the puzzle has been open long enough. @returns {HintResult} */
    poll() {
      const reason = blockedReason();
      if (reason) return { granted: false, reason };
      if (policy.mode !== HINT_MODES.AUTOMATIC) return { granted: false, reason: DENIED.NOT_YET };
      const wait = active.given === 0 ? settings.autoFirstAfterSeconds : settings.autoRepeatSeconds;
      if (now() - active.lastEventAt < wait * 1000) return { granted: false, reason: DENIED.NOT_YET };
      return grant();
    },

    hintsUsedInGame: () => usedInGame,
  };
}
