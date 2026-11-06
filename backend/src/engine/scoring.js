/**
 * One score for the whole family, built from itemized lines so the final
 * report can show exactly where every point came from. The score may go below
 * zero. Wrong answers cost nothing, so children are never afraid to guess.
 * All amounts come from config; this file holds only the rules.
 */

/**
 * @typedef {object} ScoringSettings
 * @property {number} puzzleBonus
 * @property {{ points: number, perSeconds: number }} timeBonus
 * @property {number[]} hintCosts
 * @property {number} overrunPenaltyPerMinute
 */

/**
 * One line of the report. `amount` is signed: bonuses positive, costs negative.
 * @typedef {object} ScoreLine
 * @property {'puzzle-bonus' | 'hint-cost' | 'time-bonus' | 'overrun-penalty'} type
 * @property {number} amount
 * @property {string} [puzzleId]
 * @property {number} [hintNumber]       1 for the first hint of a puzzle, and so on.
 * @property {number} [secondsRemaining] On the time bonus line.
 * @property {number} [minutesOver]      On the overrun line.
 */

const SECONDS_PER_MINUTE = 60;

/** @param {ScoringSettings} settings */
export function createScoreKeeper(settings) {
  /** @type {ScoreLine[]} */
  const lines = [];
  /** @type {Set<string>} */
  const solved = new Set();
  /** @type {Map<string, number>} */
  const hintsUsed = new Map();

  return {
    /** A puzzle was solved. Counting one twice would inflate the score, so it is an error. */
    recordPuzzleSolved(puzzleId) {
      if (solved.has(puzzleId)) throw new Error(`Puzzle "${puzzleId}" was already scored`);
      solved.add(puzzleId);
      lines.push({ type: 'puzzle-bonus', amount: settings.puzzleBonus, puzzleId });
    },

    /**
     * A hint was shown. Its cost depends on which hint it is for this puzzle.
     * @param {string} puzzleId
     * @param {number[]} [costsOverride] the puzzle's own costs, if its question file sets any
     */
    recordHint(puzzleId, costsOverride) {
      const hintNumber = (hintsUsed.get(puzzleId) ?? 0) + 1;
      hintsUsed.set(puzzleId, hintNumber);
      const costs = costsOverride ?? settings.hintCosts;
      // More hints than listed costs: keep charging the last listed cost.
      const cost = costs[Math.min(hintNumber, costs.length) - 1];
      lines.push({ type: 'hint-cost', amount: -cost, puzzleId, hintNumber });
    },

    /**
     * The itemized report. Time-based lines are added here because they depend
     * on how the game ended, not on any single event.
     * @param {{ secondsRemaining: number }} ending  negative when the game ran over time
     */
    buildReport({ secondsRemaining }) {
      const all = [...lines];

      if (secondsRemaining > 0) {
        const blocks = Math.floor(secondsRemaining / settings.timeBonus.perSeconds);
        if (blocks > 0) {
          all.push({ type: 'time-bonus', amount: blocks * settings.timeBonus.points, secondsRemaining });
        }
      } else if (secondsRemaining < 0) {
        // Every started minute counts, so 10 seconds over is one minute over.
        const minutesOver = Math.ceil(-secondsRemaining / SECONDS_PER_MINUTE);
        all.push({ type: 'overrun-penalty', amount: -minutesOver * settings.overrunPenaltyPerMinute, minutesOver });
      }

      /** @type {Record<ScoreLine['type'], number>} */
      const totals = { 'puzzle-bonus': 0, 'hint-cost': 0, 'time-bonus': 0, 'overrun-penalty': 0 };
      for (const line of all) totals[line.type] += line.amount;

      return {
        lines: all,
        totals,
        score: all.reduce((sum, line) => sum + line.amount, 0),
      };
    },
  };
}
