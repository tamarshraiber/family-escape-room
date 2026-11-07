import { multipleChoice } from './multipleChoice.js';
import { textInput } from './textInput.js';

/** The single place where puzzle types are listed on the client. A new type is a new file plus one line here. */
const RENDERERS = [multipleChoice, textInput];

const byType = new Map(RENDERERS.map((renderer) => [renderer.type, renderer]));

/**
 * Draws a puzzle into `container`.
 * @returns {boolean} false if this client does not know the puzzle type
 */
export function renderPuzzle(container, puzzle, submit) {
  const renderer = byType.get(puzzle.type);
  if (!renderer) return false;
  renderer.render(container, puzzle, submit);
  return true;
}
