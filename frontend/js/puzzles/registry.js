import { dials } from './dials.js';
import { lights } from './lights.js';
import { multipleChoice } from './multipleChoice.js';
import { numberLetters } from './numberLetters.js';
import { order } from './order.js';
import { scene } from './scene.js';
import { textInput } from './textInput.js';

/** The single place where puzzle types are listed on the client. A new type is a new file plus one line here. */
const RENDERERS = [multipleChoice, textInput, order, dials, lights, scene, numberLetters];

const byType = new Map(RENDERERS.map((renderer) => [renderer.type, renderer]));

/**
 * Draws a puzzle's answer board into `container`.
 * @param {{ context?: import('../richText.js').TextContext }} [helpers]
 * @returns {boolean} false if this client does not know the puzzle type
 */
export function renderPuzzle(container, puzzle, submit, helpers) {
  const renderer = byType.get(puzzle.type);
  if (!renderer) return false;
  renderer.render(container, puzzle, submit, helpers);
  return true;
}
