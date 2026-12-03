/**
 * Turns a puzzle text from the question bank into elements:
 *   {id}      a locked piece (a padlock while closed, its value once open)
 *   [id]      an item of the puzzle (a lamp, a cub, a lever...) with its colour
 *   **text**  bold
 * Everything else is plain text, so a question file can never inject HTML.
 */

import { element } from './dom.js';
import { t } from './i18n.js';

const TOKENS = /(\{[\w-]+\}|\[[\w-]+\]|\*\*[^*]+\*\*)/g;

/**
 * @typedef {object} TextContext
 * @property {Map<string, { label: string, value?: string }>} [locks]
 * @property {Map<string, { text?: string, icon?: string, colour?: string }>} [things]
 * @property {Set<string>} [justOpened]   Ids of pieces that opened just now (they get an animation).
 * @property {string} [target]            Id of the piece a child is opening now.
 */

/** Collects what a puzzle's texts may point at. @returns {TextContext} */
export function contextOf(puzzle) {
  // A scene's items and lock buttons can be named in its texts too (a lamp board has no buttons).
  const sceneThings = puzzle.scene ? [...puzzle.scene.items, ...puzzle.scene.locks.flatMap((lock) => lock.options ?? [])] : [];
  const things = puzzle.options ?? puzzle.items ?? puzzle.dials ?? sceneThings;
  return {
    locks: new Map((puzzle.locks ?? []).map((lock) => [lock.id, lock])),
    things: new Map(things.map((thing) => [thing.id, thing])),
  };
}

/** @param {TextContext} context */
function lockChip(id, context) {
  const lock = context.locks?.get(id);
  if (!lock) return element('span', '', `{${id}}`);
  const open = lock.value !== undefined;
  const chip = element('span', 'lock', open ? lock.value : `🔒 ${lock.label}`);
  chip.dataset.open = String(open);
  chip.dataset.piece = id;
  if (context.justOpened?.has(id)) chip.classList.add('just-opened');
  if (context.target === id) chip.classList.add('target');
  if (!open) chip.title = t('lock.label');
  return chip;
}

/** An item named in a clue: its colour as a dot, then its icon and name. */
export function thingChip(thing) {
  const chip = element('span', 'thing');
  if (thing.colour) {
    const dot = element('span', 'dot');
    dot.style.setProperty('--colour', thing.colour);
    chip.append(dot);
  }
  chip.append([thing.icon, thing.text].filter(Boolean).join(' '));
  return chip;
}

/**
 * @param {string} text
 * @param {TextContext} [context]
 * @returns {DocumentFragment}
 */
export function richText(text, context = {}) {
  const fragment = document.createDocumentFragment();
  for (const part of text.split(TOKENS)) {
    if (part === '') continue;
    const id = part.slice(1, -1);
    if (part.startsWith('{') && part.endsWith('}')) fragment.append(lockChip(id, context));
    else if (part.startsWith('[') && context.things?.has(id)) fragment.append(thingChip(context.things.get(id)));
    else if (part.startsWith('**') && part.endsWith('**')) fragment.append(element('strong', '', part.slice(2, -2)));
    else fragment.append(part);
  }
  return fragment;
}
