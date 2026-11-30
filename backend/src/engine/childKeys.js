/**
 * Chooses which version of a child-key question a child gets: by age group,
 * moved one group down for an "easy" child and one up for a "hard" one.
 */

/**
 * @typedef {object} ChildKeySettings   From config.
 * @property {number[]} ageBands        Oldest age of every group except the last, e.g. [4, 6, 8] = up to 4, 5-6, 7-8, 9 and up.
 * @property {Record<'easy' | 'medium' | 'hard', number>} levelShift  Groups to move for each level.
 */

/**
 * @param {{ age?: number, level?: 'easy' | 'medium' | 'hard' }} child
 * @param {number} variantCount   How many versions the question has, youngest first.
 * @param {ChildKeySettings} settings
 * @returns {number} index of the version to ask, always within range
 */
export function pickVariantIndex({ age = 0, level = 'medium' }, variantCount, { ageBands, levelShift }) {
  const olderThan = ageBands.filter((oldest) => age > oldest).length;
  const wanted = olderThan + (levelShift[level] ?? 0);
  return Math.min(Math.max(wanted, 0), variantCount - 1);
}
