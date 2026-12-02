/**
 * Flipping-lamps renderer: a grid of lamps. A press flips the lamp and its four
 * neighbours; the board shows which lamps will flip while the finger or mouse is
 * on a lamp. When all lamps are lit the presses are sent automatically.
 */

import { button, element } from '../dom.js';
import { format, t } from '../i18n.js';

const LIT = '1';
/** How long the finished board stays on screen before the answer is sent, so the win is seen. */
const WIN_PAUSE_MS = 700;

export const lights = {
  type: 'lights',

  /**
   * @param {HTMLElement} container
   * @param {{ grid: string[] }} puzzle
   * @param {(answer: string) => void} submit
   */
  render(container, puzzle, submit) {
    const rows = puzzle.grid.length;
    const cols = puzzle.grid[0].length;
    let lamps = puzzle.grid.flatMap((line) => [...line].map((mark) => mark === LIT));
    let presses = [];
    let finished = false;

    const neighboursOf = (cell) => {
      const row = Math.floor(cell / cols);
      const col = cell % cols;
      return [cell, ...(row > 0 ? [cell - cols] : []), ...(row < rows - 1 ? [cell + cols] : []),
        ...(col > 0 ? [cell - 1] : []), ...(col < cols - 1 ? [cell + 1] : [])];
    };

    const cells = lamps.map((_, cell) => {
      const lamp = button('lamp', '', () => press(cell));
      lamp.setAttribute('aria-label', format('lights.lamp', { row: Math.floor(cell / cols) + 1, col: (cell % cols) + 1 }));
      const preview = (on) => { if (!finished) neighboursOf(cell).forEach((n) => cells[n].classList.toggle('will-flip', on)); };
      lamp.addEventListener('pointerenter', () => preview(true));
      lamp.addEventListener('pointerleave', () => preview(false));
      lamp.addEventListener('focus', () => preview(true));
      lamp.addEventListener('blur', () => preview(false));
      return lamp;
    });

    const counter = element('p', 'lights-count');
    const board = element('div', 'lights-board', cells);
    board.dir = 'ltr';
    board.style.setProperty('--cols', String(cols));

    function draw() {
      cells.forEach((lamp, cell) => {
        lamp.classList.toggle('on', lamps[cell]);
        lamp.setAttribute('aria-pressed', String(lamps[cell]));
      });
      counter.textContent = format('lights.count', { n: presses.length });
    }

    function press(cell) {
      if (finished) return;
      neighboursOf(cell).forEach((n) => { lamps[n] = !lamps[n]; });
      presses.push(cell);
      draw();
      if (lamps.every(Boolean)) {
        finished = true;
        board.classList.add('won');
        setTimeout(() => submit(presses.join()), WIN_PAUSE_MS);
      }
    }

    const restart = button('secondary', t('lights.restart'), () => {
      if (finished) return;
      lamps = puzzle.grid.flatMap((line) => [...line].map((mark) => mark === LIT));
      presses = [];
      draw();
    });

    container.replaceChildren(board, counter, element('p', 'lights-rule', t('lights.rule')), element('div', 'board-actions', restart));
    draw();
  },
};
